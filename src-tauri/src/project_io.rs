use serde::{Deserialize, Serialize};
use std::fs::File;
use std::io::{Read, Write};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectManifest {
    pub format_version: u32,
    pub project_name: String,
    pub mc_version: String,
    pub mc_data_version: i32,
    pub saved_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectPayload {
    pub manifest: ProjectManifest,
    pub datums_json: String,
    pub layers_json: String,
    pub voxels_json: String,
    #[serde(default)]
    pub features_json: String,
    #[serde(default)]
    pub prefabs_json: String,
    #[serde(default)]
    pub references_json: String,
}

pub fn save_mcbcad_file(path: &str, payload: &ProjectPayload) -> Result<(), String> {
    let file = File::create(path).map_err(|e| format!("无法创建工程文件: {}", e))?;
    let mut zip = ZipWriter::new(file);
    let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

    let manifest_str =
        serde_json::to_string_pretty(&payload.manifest).map_err(|e| e.to_string())?;

    zip.start_file("manifest.json", opts)
        .map_err(|e| e.to_string())?;
    zip.write_all(manifest_str.as_bytes())
        .map_err(|e| e.to_string())?;

    zip.start_file("datums.json", opts)
        .map_err(|e| e.to_string())?;
    zip.write_all(payload.datums_json.as_bytes())
        .map_err(|e| e.to_string())?;

    zip.start_file("layers.json", opts)
        .map_err(|e| e.to_string())?;
    zip.write_all(payload.layers_json.as_bytes())
        .map_err(|e| e.to_string())?;

    zip.start_file("chunks/voxels.json", opts)
        .map_err(|e| e.to_string())?;
    zip.write_all(payload.voxels_json.as_bytes())
        .map_err(|e| e.to_string())?;

    let feat_data = if payload.features_json.is_empty() {
        "{}"
    } else {
        payload.features_json.as_str()
    };
    zip.start_file("sketches/features.json", opts)
        .map_err(|e| e.to_string())?;
    zip.write_all(feat_data.as_bytes())
        .map_err(|e| e.to_string())?;

    let prefabs_data = if payload.prefabs_json.is_empty() {
        "[]"
    } else {
        payload.prefabs_json.as_str()
    };
    zip.start_file("assets/prefabs.json", opts)
        .map_err(|e| e.to_string())?;
    zip.write_all(prefabs_data.as_bytes())
        .map_err(|e| e.to_string())?;

    let refs_data = if payload.references_json.is_empty() {
        "[]"
    } else {
        payload.references_json.as_str()
    };
    zip.start_file("assets/references.json", opts)
        .map_err(|e| e.to_string())?;
    zip.write_all(refs_data.as_bytes())
        .map_err(|e| e.to_string())?;

    zip.finish().map_err(|e| e.to_string())?;
    Ok(())
}

pub fn load_mcbcad_file(path: &str) -> Result<ProjectPayload, String> {
    let file = File::open(path).map_err(|e| format!("无法打开工程文件: {}", e))?;
    let mut archive = ZipArchive::new(file).map_err(|e| format!("无效的 .mcbcad 文件: {}", e))?;

    let read_entry = |arch: &mut ZipArchive<File>, name: &str| -> Result<String, String> {
        let mut f = arch
            .by_name(name)
            .map_err(|_| format!("工程文件缺少必需条目: {}", name))?;
        let mut s = String::new();
        f.read_to_string(&mut s).map_err(|e| e.to_string())?;
        Ok(s)
    };

    let manifest_str = read_entry(&mut archive, "manifest.json")?;
    let manifest: ProjectManifest =
        serde_json::from_str(&manifest_str).map_err(|e| format!("manifest 解析失败: {}", e))?;
    let datums_json = read_entry(&mut archive, "datums.json")?;
    let layers_json = read_entry(&mut archive, "layers.json")?;
    let voxels_json = read_entry(&mut archive, "chunks/voxels.json")?;
    let features_json = read_entry(&mut archive, "sketches/features.json")
        .unwrap_or_else(|_| "{}".to_string());
    let prefabs_json = read_entry(&mut archive, "assets/prefabs.json")
        .unwrap_or_else(|_| "[]".to_string());
    let references_json = read_entry(&mut archive, "assets/references.json")
        .unwrap_or_else(|_| "[]".to_string());

    Ok(ProjectPayload {
        manifest,
        datums_json,
        layers_json,
        voxels_json,
        features_json,
        prefabs_json,
        references_json,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_mcbcad_roundtrip() {
        let tmp = std::env::temp_dir().join("test_blueprint_roundtrip.mcbcad");
        let tmp_str = tmp.to_string_lossy().to_string();

        let payload = ProjectPayload {
            manifest: ProjectManifest {
                format_version: 1,
                project_name: "CastleGate".to_string(),
                mc_version: "1.21.4".to_string(),
                mc_data_version: 4189,
                saved_at: "2026-12-06T19:30:00Z".to_string(),
            },
            datums_json: r#"[{"id":"top","axis":"Y","offset":0}]"#.to_string(),
            layers_json: r#"[{"id":"l1","name":"结构层","visible":true}]"#.to_string(),
            voxels_json: r#"{"l1":{"0,0,0":"minecraft:stone_bricks"}}"#.to_string(),
            features_json: r#"{"l2":[{"id":"f1","shape":"circle","radius":5}]}"#.to_string(),
            prefabs_json: r#"[{"id":"p1","name":"Lamp"}]"#.to_string(),
            references_json: r#"[{"id":"r1","name":"plan.png"}]"#.to_string(),
        };

        save_mcbcad_file(&tmp_str, &payload).expect("save should succeed");
        let loaded = load_mcbcad_file(&tmp_str).expect("load should succeed");

        assert_eq!(loaded.manifest.project_name, "CastleGate");
        assert_eq!(loaded.manifest.mc_data_version, 4189);
        assert_eq!(loaded.datums_json, payload.datums_json);
        assert_eq!(loaded.layers_json, payload.layers_json);
        assert_eq!(loaded.voxels_json, payload.voxels_json);
        assert_eq!(loaded.features_json, payload.features_json);
        assert_eq!(loaded.prefabs_json, payload.prefabs_json);
        assert_eq!(loaded.references_json, payload.references_json);

        let _ = std::fs::remove_file(&tmp);
    }
}
