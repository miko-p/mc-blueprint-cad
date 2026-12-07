mod formats;
mod litematic;
mod mcp_bridge;
mod project_io;
mod resource_pack;

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use formats::{ExportMultiFormatRequest, ExportMultiFormatResult, ImportedBlueprintResult};
use litematic::{ExportLitematicRequest, ExportLitematicResult};
use mcp_bridge::{McpBridgeState, McpBridgeStatus};
use project_io::ProjectPayload;
use resource_pack::{DiscoveredPack, LoadedResourcePack};
use serde::Serialize;
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tauri::{Manager, State};

fn app_local_data_dir() -> Result<PathBuf, String> {
    let base = dirs::data_local_dir().ok_or_else(|| "无法定位本机应用数据目录".to_string())?;
    let dir = base.join("com.mcblueprint.cad");
    std::fs::create_dir_all(&dir).map_err(|e| format!("创建应用数据目录失败: {}", e))?;
    Ok(dir)
}

#[derive(Debug, Clone, Serialize)]
struct LoadedReferenceImage {
    name: String,
    data_url: String,
}

#[tauri::command]
fn scan_minecraft_packs() -> Vec<DiscoveredPack> {
    resource_pack::scan_minecraft_packs()
}

#[tauri::command]
fn load_resource_pack(
    archive_path: String,
    requested_stems: Vec<String>,
) -> Result<LoadedResourcePack, String> {
    resource_pack::load_textures_from_archive(&archive_path, &requested_stems)
}

#[tauri::command]
fn save_mcbcad_project(path: String, payload: ProjectPayload) -> Result<(), String> {
    project_io::save_mcbcad_file(&path, &payload)
}

#[tauri::command]
fn load_mcbcad_project(path: String) -> Result<ProjectPayload, String> {
    project_io::load_mcbcad_file(&path)
}

#[tauri::command]
fn export_litematic_file(req: ExportLitematicRequest) -> Result<ExportLitematicResult, String> {
    litematic::write_litematic_file(&req).map_err(|e| e.to_string())
}

#[tauri::command]
fn export_multi_format_file(
    req: ExportMultiFormatRequest,
) -> Result<ExportMultiFormatResult, String> {
    formats::write_multi_format_file(&req)
}

#[tauri::command]
fn import_blueprint_file(path: String) -> Result<ImportedBlueprintResult, String> {
    formats::import_blueprint_file(&path)
}

#[tauri::command]
fn load_reference_image(path: String) -> Result<LoadedReferenceImage, String> {
    let p = Path::new(&path);
    let bytes = std::fs::read(p).map_err(|e| format!("无法读取图片文件: {}", e))?;
    let ext = p
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("png")
        .to_lowercase();
    let mime = match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        _ => "image/png",
    };
    let name = p
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("reference.png")
        .to_string();
    Ok(LoadedReferenceImage {
        name,
        data_url: format!("data:{};base64,{}", mime, BASE64.encode(&bytes)),
    })
}

#[tauri::command]
fn write_text_file(path: String, content: String) -> Result<(), String> {
    std::fs::write(&path, content.as_bytes()).map_err(|e| format!("写入文件失败: {}", e))
}

#[tauri::command]
fn get_mcp_bridge_status(bridge: State<'_, Arc<McpBridgeState>>) -> McpBridgeStatus {
    bridge.status()
}

#[tauri::command]
fn set_mcp_bridge_enabled(
    bridge: State<'_, Arc<McpBridgeState>>,
    enabled: bool,
) -> McpBridgeStatus {
    bridge.set_enabled(enabled);
    bridge.status()
}

#[tauri::command]
fn respond_mcp_rpc(
    bridge: State<'_, Arc<McpBridgeState>>,
    id: String,
    response: Value,
) -> bool {
    bridge.resolve_request(&id, response)
}

#[tauri::command]
fn load_style_library() -> Result<Option<String>, String> {
    let path = app_local_data_dir()?.join("style_library.json");
    if !path.exists() {
        return Ok(None);
    }
    let text = std::fs::read_to_string(&path).map_err(|e| format!("读取风格库失败: {}", e))?;
    Ok(Some(text))
}

#[tauri::command]
fn save_style_library(content: String) -> Result<(), String> {
    let path = app_local_data_dir()?.join("style_library.json");
    std::fs::write(&path, content.as_bytes()).map_err(|e| format!("保存风格库失败: {}", e))
}

#[tauri::command]
fn save_autosave_project(payload: ProjectPayload) -> Result<(), String> {
    let path = app_local_data_dir()?.join("autosave.mcbcad");
    let path_str = path.to_string_lossy().to_string();
    project_io::save_mcbcad_file(&path_str, &payload)
}

#[tauri::command]
fn load_autosave_project() -> Result<Option<ProjectPayload>, String> {
    let path = app_local_data_dir()?.join("autosave.mcbcad");
    if !path.exists() {
        return Ok(None);
    }
    let path_str = path.to_string_lossy().to_string();
    let payload = project_io::load_mcbcad_file(&path_str)?;
    Ok(Some(payload))
}

#[tauri::command]
fn check_autosave_exists() -> bool {
    app_local_data_dir()
        .map(|d| d.join("autosave.mcbcad").exists())
        .unwrap_or(false)
}

#[tauri::command]
fn clear_autosave_project() -> Result<(), String> {
    let path = app_local_data_dir()?.join("autosave.mcbcad");
    if path.exists() {
        std::fs::remove_file(&path).map_err(|e| format!("清理自动暂存失败: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
fn write_base64_file(path: String, base64_data: String) -> Result<(), String> {
    let raw = base64_data
        .split_once(',')
        .map(|(_, b)| b)
        .unwrap_or(&base64_data);
    let bytes = BASE64
        .decode(raw)
        .map_err(|e| format!("Base64 解码失败: {}", e))?;
    std::fs::write(&path, bytes).map_err(|e| format!("写入二进制文件失败: {}", e))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let bridge_state = McpBridgeState::new();
    let bridge_for_setup = Arc::clone(&bridge_state);

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .manage(bridge_state)
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(move |app| {
            mcp_bridge::start_mcp_bridge(app.handle().clone(), bridge_for_setup);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            scan_minecraft_packs,
            load_resource_pack,
            save_mcbcad_project,
            load_mcbcad_project,
            export_litematic_file,
            export_multi_format_file,
            import_blueprint_file,
            load_reference_image,
            write_text_file,
            get_mcp_bridge_status,
            set_mcp_bridge_enabled,
            respond_mcp_rpc,
            load_style_library,
            save_style_library,
            save_autosave_project,
            load_autosave_project,
            check_autosave_exists,
            clear_autosave_project,
            write_base64_file,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
