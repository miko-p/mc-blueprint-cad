use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

pub const MCP_BRIDGE_PORT: u16 = 17420;
static NEXT_REQ_ID: AtomicU64 = AtomicU64::new(1);

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct McpRpcEventPayload {
    pub id: String,
    pub tool: String,
    pub args: Value,
}

#[derive(Debug, Clone, Serialize)]
pub struct McpBridgeStatus {
    pub enabled: bool,
    pub running: bool,
    pub port: u16,
    pub endpoint: String,
}

pub struct McpBridgeState {
    pub enabled: AtomicBool,
    pub running: AtomicBool,
    pending: Mutex<HashMap<String, mpsc::Sender<Value>>>,
}

impl McpBridgeState {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            enabled: AtomicBool::new(true),
            running: AtomicBool::new(false),
            pending: Mutex::new(HashMap::new()),
        })
    }

    pub fn status(&self) -> McpBridgeStatus {
        McpBridgeStatus {
            enabled: self.enabled.load(Ordering::SeqCst),
            running: self.running.load(Ordering::SeqCst),
            port: MCP_BRIDGE_PORT,
            endpoint: format!("http://127.0.0.1:{}", MCP_BRIDGE_PORT),
        }
    }

    pub fn set_enabled(&self, val: bool) {
        self.enabled.store(val, Ordering::SeqCst);
    }

    pub fn resolve_request(&self, id: &str, response: Value) -> bool {
        if let Ok(mut map) = self.pending.lock() {
            if let Some(tx) = map.remove(id) {
                let _ = tx.send(response);
                return true;
            }
        }
        false
    }
}

/// Starts a lightweight localhost-only (127.0.0.1:17420) HTTP JSON-RPC bridge
/// so external MCP servers can drive the live MC-BluePrint CAD window in real time.
pub fn start_mcp_bridge(app: AppHandle, state: Arc<McpBridgeState>) {
    let addr = format!("127.0.0.1:{}", MCP_BRIDGE_PORT);
    let listener = match TcpListener::bind(&addr) {
        Ok(l) => l,
        Err(e) => {
            eprintln!("[MCP Bridge] Failed to bind {}: {}", addr, e);
            return;
        }
    };
    state.running.store(true, Ordering::SeqCst);

    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let app_clone = app.clone();
            let state_clone = Arc::clone(&state);
            thread::spawn(move || {
                handle_client(stream, app_clone, state_clone);
            });
        }
    });
}

fn write_http_json(stream: &mut TcpStream, status_line: &str, body: &Value) {
    let body_bytes = serde_json::to_vec(body).unwrap_or_else(|_| b"{}".to_vec());
    let header = format!(
        "HTTP/1.1 {}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        status_line,
        body_bytes.len()
    );
    let _ = stream.write_all(header.as_bytes());
    let _ = stream.write_all(&body_bytes);
    let _ = stream.flush();
}

fn handle_client(mut stream: TcpStream, app: AppHandle, state: Arc<McpBridgeState>) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(10)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(10)));

    let mut reader = BufReader::new(match stream.try_clone() {
        Ok(s) => s,
        Err(_) => return,
    });

    let mut request_line = String::new();
    if reader.read_line(&mut request_line).is_err() || request_line.is_empty() {
        return;
    }

    let parts: Vec<&str> = request_line.split_whitespace().collect();
    if parts.len() < 2 {
        write_http_json(&mut stream, "400 Bad Request", &json!({ "ok": false, "error": "Invalid HTTP request" }));
        return;
    }
    let method = parts[0];
    let path = parts[1];

    // Read headers
    let mut content_length: usize = 0;
    loop {
        let mut line = String::new();
        if reader.read_line(&mut line).is_err() {
            return;
        }
        let trimmed = line.trim();
        if trimmed.is_empty() {
            break;
        }
        if let Some((k, v)) = trimmed.split_once(':') {
            if k.eq_ignore_ascii_case("content-length") {
                content_length = v.trim().parse().unwrap_or(0);
            }
        }
    }

    // GET /health
    if method == "GET" && path == "/health" {
        let st = state.status();
        write_http_json(
            &mut stream,
            "200 OK",
            &json!({
                "ok": true,
                "app": "MC-BluePrint CAD",
                "version": env!("CARGO_PKG_VERSION"),
                "enabled": st.enabled,
                "port": st.port
            }),
        );
        return;
    }

    // POST /rpc
    if method != "POST" || path != "/rpc" {
        write_http_json(
            &mut stream,
            "404 Not Found",
            &json!({ "ok": false, "error": "Use GET /health or POST /rpc" }),
        );
        return;
    }

    if !state.enabled.load(Ordering::SeqCst) {
        write_http_json(
            &mut stream,
            "503 Service Unavailable",
            &json!({
                "ok": false,
                "error": "AI 桥接当前已在 MC-BluePrint CAD 桌面端暂停，请在客户端顶部栏重新启用后再试。"
            }),
        );
        return;
    }

    if content_length > 16 * 1024 * 1024 {
        write_http_json(
            &mut stream,
            "413 Payload Too Large",
            &json!({ "ok": false, "error": "Request body too large" }),
        );
        return;
    }

    let mut body_buf = vec![0u8; content_length];
    if content_length > 0 && reader.read_exact(&mut body_buf).is_err() {
        write_http_json(
            &mut stream,
            "400 Bad Request",
            &json!({ "ok": false, "error": "Failed to read request body" }),
        );
        return;
    }

    let req_json: Value = match serde_json::from_slice(&body_buf) {
        Ok(v) => v,
        Err(e) => {
            write_http_json(
                &mut stream,
                "400 Bad Request",
                &json!({ "ok": false, "error": format!("Invalid JSON: {}", e) }),
            );
            return;
        }
    };

    let tool = match req_json.get("tool").and_then(|v| v.as_str()) {
        Some(t) if !t.is_empty() => t.to_string(),
        _ => {
            write_http_json(
                &mut stream,
                "400 Bad Request",
                &json!({ "ok": false, "error": "Missing 'tool' field" }),
            );
            return;
        }
    };
    let args = req_json.get("args").cloned().unwrap_or_else(|| json!({}));

    let req_id = format!(
        "rpc-{}-{}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0),
        NEXT_REQ_ID.fetch_add(1, Ordering::Relaxed)
    );

    let (tx, rx) = mpsc::channel::<Value>();
    if let Ok(mut map) = state.pending.lock() {
        map.insert(req_id.clone(), tx);
    }

    let payload = McpRpcEventPayload {
        id: req_id.clone(),
        tool,
        args,
    };

    if let Err(e) = app.emit("mcp-rpc-request", payload) {
        if let Ok(mut map) = state.pending.lock() {
            map.remove(&req_id);
        }
        write_http_json(
            &mut stream,
            "500 Internal Server Error",
            &json!({ "ok": false, "error": format!("Failed to emit to UI: {}", e) }),
        );
        return;
    }

    match rx.recv_timeout(Duration::from_secs(25)) {
        Ok(resp) => write_http_json(&mut stream, "200 OK", &resp),
        Err(_) => {
            if let Ok(mut map) = state.pending.lock() {
                map.remove(&req_id);
            }
            write_http_json(
                &mut stream,
                "504 Gateway Timeout",
                &json!({
                    "ok": false,
                    "error": "桌面端响应超时（请确认 MC-BluePrint CAD 主窗口已正常加载）"
                }),
            );
        }
    }
}
