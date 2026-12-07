use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use serde::Serialize;
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::fs::{self, File};
use std::io::{Read, Seek};
use std::path::{Path, PathBuf};
use zip::ZipArchive;

#[derive(Debug, Clone, Serialize)]
pub struct DiscoveredPack {
    pub name: String,
    pub path: String,
    pub kind: String, // "version_jar" | "resource_pack"
}

#[derive(Debug, Clone, Serialize)]
pub struct DiscoveredBlockMeta {
    pub id: String,
    pub zh_name: Option<String>,
    pub en_name: Option<String>,
    pub shape: String,
    pub top: Option<String>,
    pub bottom: Option<String>,
    pub side: Option<String>,
    pub all: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct LoadedResourcePack {
    pub source_path: String,
    pub source_name: String,
    pub loaded_count: usize,
    pub block_count: usize,
    pub has_zh_lang: bool,
    /// Map of texture stem (e.g. "stone_bricks", "oak_log_top") -> "data:image/png;base64,..."
    pub textures: HashMap<String, String>,
    /// All buildable blocks discovered via assets/minecraft/blockstates/*.json
    pub discovered_blocks: Vec<DiscoveredBlockMeta>,
}

/// Scans standard Minecraft locations (%APPDATA%/.minecraft/versions & resourcepacks)
pub fn scan_minecraft_packs() -> Vec<DiscoveredPack> {
    let mut results: Vec<DiscoveredPack> = Vec::new();
    let mut candidate_roots: Vec<PathBuf> = Vec::new();

    if let Some(roaming) = dirs::data_dir() {
        candidate_roots.push(roaming.join(".minecraft"));
    }
    if let Some(home) = dirs::home_dir() {
        candidate_roots.push(home.join(".minecraft"));
    }

    for root in candidate_roots {
        if !root.exists() {
            continue;
        }

        let versions_dir = root.join("versions");
        if let Ok(entries) = fs::read_dir(&versions_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_dir() {
                    if let Some(ver_name) = path.file_name().and_then(|s| s.to_str()) {
                        let jar_path = path.join(format!("{}.jar", ver_name));
                        if jar_path.is_file() {
                            results.push(DiscoveredPack {
                                name: format!("Minecraft {}", ver_name),
                                path: jar_path.to_string_lossy().to_string(),
                                kind: "version_jar".to_string(),
                            });
                        }
                    }
                }
            }
        }

        let rp_dir = root.join("resourcepacks");
        if let Ok(entries) = fs::read_dir(&rp_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_file() {
                    if let Some(ext) = path.extension().and_then(|s| s.to_str()) {
                        if ext.eq_ignore_ascii_case("zip") {
                            let name = path
                                .file_stem()
                                .and_then(|s| s.to_str())
                                .unwrap_or("ResourcePack")
                                .to_string();
                            results.push(DiscoveredPack {
                                name,
                                path: path.to_string_lossy().to_string(),
                                kind: "resource_pack".to_string(),
                            });
                        }
                    }
                }
            }
        }
    }

    results.sort_by(|a, b| b.name.cmp(&a.name));
    results.dedup_by(|a, b| a.path.eq_ignore_ascii_case(&b.path));
    results
}

#[derive(Debug, Clone)]
struct RawModel {
    parent: Option<String>,
    textures: HashMap<String, String>,
}

fn clean_model_ref(raw: &str) -> String {
    let s = raw.strip_prefix("minecraft:").unwrap_or(raw);
    s.strip_prefix("block/").unwrap_or(s).to_string()
}

fn clean_texture_stem(raw: &str) -> Option<String> {
    if raw.starts_with('#') {
        return None;
    }
    let s = raw.strip_prefix("minecraft:").unwrap_or(raw);
    let s = s.strip_prefix("block/").unwrap_or(s);
    if s.is_empty() || s.contains('/') {
        return None;
    }
    Some(s.to_string())
}

fn extract_first_model_from_blockstate(val: &Value) -> Option<String> {
    if let Some(variants) = val.get("variants").and_then(|v| v.as_object()) {
        // Prefer default/empty variant or facing=north,half=bottom if present
        let preferred_keys = ["", "facing=north,half=bottom,shape=straight", "type=bottom", "axis=y"];
        for pk in preferred_keys {
            if let Some(entry) = variants.get(pk) {
                if let Some(m) = extract_model_field(entry) {
                    return Some(m);
                }
            }
        }
        for (_, entry) in variants {
            if let Some(m) = extract_model_field(entry) {
                return Some(m);
            }
        }
    }
    if let Some(mp) = val.get("multipart").and_then(|v| v.as_array()) {
        for part in mp {
            if let Some(apply) = part.get("apply") {
                if let Some(m) = extract_model_field(apply) {
                    return Some(m);
                }
            }
        }
    }
    None
}

fn extract_model_field(v: &Value) -> Option<String> {
    if let Some(obj) = v.as_object() {
        if let Some(m) = obj.get("model").and_then(|s| s.as_str()) {
            return Some(clean_model_ref(m));
        }
    }
    if let Some(arr) = v.as_array() {
        for item in arr {
            if let Some(m) = extract_model_field(item) {
                return Some(m);
            }
        }
    }
    None
}

fn is_technical_unbuildable_block(stem: &str) -> bool {
    if matches!(
        stem,
        "air"
            | "cave_air"
            | "void_air"
            | "moving_piston"
            | "piston_head"
            | "bubble_column"
            | "fire"
            | "soul_fire"
            | "nether_portal"
            | "end_portal"
            | "end_gateway"
            | "frosted_ice"
            | "water_cauldron"
            | "lava_cauldron"
            | "powder_snow_cauldron"
            | "structure_void"
            | "light"
            | "barrier"
            | "lava"
    ) {
        return true;
    }
    if stem.starts_with("potted_")
        || stem.starts_with("attached_")
        || stem.ends_with("_wall_torch")
        || stem.ends_with("_wall_sign")
        || stem.ends_with("_wall_hanging_sign")
        || stem.ends_with("_wall_banner")
        || stem.ends_with("_wall_head")
        || stem.ends_with("_wall_skull")
        || stem.ends_with("_wall_fan")
        || stem.ends_with("_stem")
        || stem.ends_with("_plant")
        || stem.contains("candle_cake")
    {
        return true;
    }
    false
}

fn infer_shape(stem: &str, parents: &[String]) -> String {
    if stem.ends_with("_stairs") {
        return "stairs".to_string();
    }
    if stem.ends_with("_slab") {
        return "slab".to_string();
    }
    if stem.ends_with("_wall") {
        return "wall".to_string();
    }
    if stem.ends_with("_fence_gate") {
        return "fence_gate".to_string();
    }
    if stem.ends_with("_fence") {
        return "fence".to_string();
    }
    if stem.ends_with("_trapdoor") {
        return "trapdoor".to_string();
    }
    if stem.ends_with("_door") {
        return "door".to_string();
    }
    if stem.ends_with("_button") {
        return "button".to_string();
    }
    if stem.ends_with("_pressure_plate") {
        return "pressure_plate".to_string();
    }
    if stem.ends_with("_pane") || stem == "iron_bars" {
        return "pane".to_string();
    }
    if stem.ends_with("_carpet") || stem == "moss_carpet" || stem == "pale_moss_carpet" {
        return "carpet".to_string();
    }
    if stem == "lantern" || stem == "soul_lantern" {
        return "lantern".to_string();
    }
    if stem.ends_with("_torch") || stem == "torch" || stem == "redstone_torch" {
        return "torch".to_string();
    }
    if stem == "end_rod" || stem == "chain" || stem == "lightning_rod" {
        return "rod".to_string();
    }
    if stem.ends_with("_rail") || stem == "rail" || stem == "redstone_wire" || stem == "repeater" || stem == "comparator" {
        return "rail".to_string();
    }
    if stem.ends_with("_log")
        || stem.ends_with("_wood")
        || stem.ends_with("_stem")
        || stem.ends_with("_hyphae")
        || stem.ends_with("_pillar")
        || stem.ends_with("_froglight")
        || stem == "basalt"
        || stem == "polished_basalt"
        || stem == "bone_block"
        || stem == "hay_block"
        || stem == "deepslate"
    {
        return "pillar".to_string();
    }

    // Check model parent chain for cross plants/flowers/saplings/tall grass
    for p in parents {
        if p.contains("cross") || p.contains("tinted_cross") || p.contains("crop") || p.contains("flowerbed") {
            return "cross".to_string();
        }
        if p.contains("rail") {
            return "rail".to_string();
        }
        if p.contains("carpet") {
            return "carpet".to_string();
        }
        if p.contains("button") {
            return "button".to_string();
        }
        if p.contains("pressure_plate") {
            return "pressure_plate".to_string();
        }
        if p.contains("fence_gate") {
            return "fence_gate".to_string();
        }
        if p.contains("fence") {
            return "fence".to_string();
        }
        if p.contains("wall") {
            return "wall".to_string();
        }
        if p.contains("stairs") {
            return "stairs".to_string();
        }
        if p.contains("slab") {
            return "slab".to_string();
        }
        if p.contains("trapdoor") {
            return "trapdoor".to_string();
        }
        if p.contains("door") {
            return "door".to_string();
        }
        if p.contains("pane") {
            return "pane".to_string();
        }
    }

    "cube".to_string()
}

fn resolve_texture_var(key: &str, map: &HashMap<String, String>) -> Option<String> {
    let mut cur = map.get(key)?;
    for _ in 0..8 {
        if let Some(var_name) = cur.strip_prefix('#') {
            cur = map.get(var_name)?;
        } else {
            return clean_texture_stem(cur);
        }
    }
    None
}

/// Attempts to locate official Mojang Chinese translations (zh_cn.json) from the sibling
/// `.minecraft/assets/indexes/*.json` + `objects/<hh>/<hash>` directory when loading a version `.jar`.
fn try_load_sibling_zh_cn_lang(archive_path: &Path) -> HashMap<String, String> {
    let mut lang_map = HashMap::new();
    // Typical layout: <mc_dir>/versions/<ver>/<ver>.jar -> mc_dir is 2 levels up from version dir (3 parents)
    let mut candidate_assets_dirs: Vec<PathBuf> = Vec::new();
    if let Some(p1) = archive_path.parent() {
        if let Some(p2) = p1.parent() {
            if let Some(p3) = p2.parent() {
                candidate_assets_dirs.push(p3.join("assets"));
            }
            candidate_assets_dirs.push(p2.join("assets"));
        }
    }
    if let Some(roaming) = dirs::data_dir() {
        candidate_assets_dirs.push(roaming.join(".minecraft").join("assets"));
    }

    for assets_dir in candidate_assets_dirs {
        let indexes_dir = assets_dir.join("indexes");
        let objects_dir = assets_dir.join("objects");
        if !indexes_dir.is_dir() || !objects_dir.is_dir() {
            continue;
        }
        let mut index_files: Vec<PathBuf> = fs::read_dir(&indexes_dir)
            .ok()
            .into_iter()
            .flatten()
            .flatten()
            .map(|e| e.path())
            .filter(|p| p.extension().and_then(|s| s.to_str()) == Some("json"))
            .collect();
        // Sort newest/largest version index first
        index_files.sort_by(|a, b| b.file_name().cmp(&a.file_name()));

        for idx_path in index_files {
            let Ok(text) = fs::read_to_string(&idx_path) else {
                continue;
            };
            let Ok(json) = serde_json::from_str::<Value>(&text) else {
                continue;
            };
            let hash = json
                .get("objects")
                .and_then(|o| o.get("minecraft/lang/zh_cn.json"))
                .and_then(|e| e.get("hash"))
                .and_then(|h| h.as_str());
            if let Some(h) = hash {
                if h.len() >= 2 {
                    let obj_path = objects_dir.join(&h[0..2]).join(h);
                    if let Ok(lang_str) = fs::read_to_string(&obj_path) {
                        if let Ok(parsed) = serde_json::from_str::<HashMap<String, String>>(&lang_str) {
                            for (k, v) in parsed {
                                if let Some(stem) = k.strip_prefix("block.minecraft.") {
                                    lang_map.insert(stem.to_string(), v);
                                }
                            }
                            if !lang_map.is_empty() {
                                return lang_map;
                            }
                        }
                    }
                }
            }
        }
    }

    lang_map
}

pub fn load_pack_from_reader<R: Read + Seek>(
    reader: R,
    source_path: &str,
    source_name: &str,
    requested_stems: &[String],
    external_zh_lang: HashMap<String, String>,
) -> Result<LoadedResourcePack, String> {
    let mut archive =
        ZipArchive::new(reader).map_err(|e| format!("文件不是有效的 ZIP/JAR 归档: {}", e))?;

    let mut blockstate_models: HashMap<String, String> = HashMap::new();
    let mut raw_models: HashMap<String, RawModel> = HashMap::new();
    let mut all_pngs: HashMap<String, Vec<u8>> = HashMap::new();
    let mut zh_lang: HashMap<String, String> = external_zh_lang;
    let mut en_lang: HashMap<String, String> = HashMap::new();

    // Single pass through the ZIP archive
    for i in 0..archive.len() {
        let mut entry = match archive.by_index(i) {
            Ok(e) => e,
            Err(_) => continue,
        };
        if entry.is_dir() {
            continue;
        }
        let name = entry.name().replace('\\', "/");

        if let Some(stem) = name
            .strip_prefix("assets/minecraft/textures/block/")
            .and_then(|s| s.strip_suffix(".png"))
        {
            if !stem.contains('/') {
                let mut bytes = Vec::new();
                if entry.read_to_end(&mut bytes).is_ok() && !bytes.is_empty() {
                    all_pngs.insert(stem.to_string(), bytes);
                }
            }
            continue;
        }

        if let Some(stem) = name
            .strip_prefix("assets/minecraft/blockstates/")
            .and_then(|s| s.strip_suffix(".json"))
        {
            if !stem.contains('/') {
                let mut s = String::new();
                if entry.read_to_string(&mut s).is_ok() {
                    if let Ok(val) = serde_json::from_str::<Value>(&s) {
                        if let Some(model_ref) = extract_first_model_from_blockstate(&val) {
                            blockstate_models.insert(stem.to_string(), model_ref);
                        }
                    }
                }
            }
            continue;
        }

        if let Some(stem) = name
            .strip_prefix("assets/minecraft/models/block/")
            .and_then(|s| s.strip_suffix(".json"))
        {
            let mut s = String::new();
            if entry.read_to_string(&mut s).is_ok() {
                if let Ok(val) = serde_json::from_str::<Value>(&s) {
                    let parent = val
                        .get("parent")
                        .and_then(|p| p.as_str())
                        .map(clean_model_ref);
                    let mut textures = HashMap::new();
                    if let Some(tex_obj) = val.get("textures").and_then(|t| t.as_object()) {
                        for (k, v) in tex_obj {
                            if let Some(tv) = v.as_str() {
                                textures.insert(k.clone(), tv.to_string());
                            }
                        }
                    }
                    raw_models.insert(stem.to_string(), RawModel { parent, textures });
                }
            }
            continue;
        }

        if name == "assets/minecraft/lang/zh_cn.json" {
            let mut s = String::new();
            if entry.read_to_string(&mut s).is_ok() {
                if let Ok(parsed) = serde_json::from_str::<HashMap<String, String>>(&s) {
                    for (k, v) in parsed {
                        if let Some(stem) = k.strip_prefix("block.minecraft.") {
                            zh_lang.insert(stem.to_string(), v);
                        }
                    }
                }
            }
            continue;
        }

        if name == "assets/minecraft/lang/en_us.json" {
            let mut s = String::new();
            if entry.read_to_string(&mut s).is_ok() {
                if let Ok(parsed) = serde_json::from_str::<HashMap<String, String>>(&s) {
                    for (k, v) in parsed {
                        if let Some(stem) = k.strip_prefix("block.minecraft.") {
                            en_lang.insert(stem.to_string(), v);
                        }
                    }
                }
            }
        }
    }

    if all_pngs.is_empty() {
        return Err(
            "该压缩包内未找到 assets/minecraft/textures/block/*.png 方块贴图，请确认选择的是 Minecraft 客户端版本 .jar 或标准资源包 .zip".to_string(),
        );
    }

    // Resolve all blocks discovered in blockstates/*.json
    let mut discovered_blocks: Vec<DiscoveredBlockMeta> = Vec::new();
    let mut needed_stems: HashSet<String> = requested_stems
        .iter()
        .map(|s| s.trim().trim_end_matches(".png").to_string())
        .collect();

    let mut block_stems: Vec<String> = blockstate_models.keys().cloned().collect();
    block_stems.sort();

    for stem in block_stems {
        if is_technical_unbuildable_block(&stem) {
            continue;
        }
        let first_model = match blockstate_models.get(&stem) {
            Some(m) => m.clone(),
            None => continue,
        };

        // Walk parent inheritance chain (child overrides parent)
        let mut merged_tex: HashMap<String, String> = HashMap::new();
        let mut parents: Vec<String> = Vec::new();
        let mut cursor = Some(first_model);
        for _ in 0..8 {
            let Some(m_name) = cursor else { break };
            parents.push(m_name.clone());
            if let Some(rm) = raw_models.get(&m_name) {
                for (k, v) in &rm.textures {
                    merged_tex.entry(k.clone()).or_insert_with(|| v.clone());
                }
                cursor = rm.parent.clone();
            } else {
                break;
            }
        }

        let pick = |keys: &[&str]| -> Option<String> {
            for &k in keys {
                if let Some(t) = resolve_texture_var(k, &merged_tex) {
                    if all_pngs.contains_key(&t) {
                        return Some(t);
                    }
                }
            }
            None
        };

        let all = pick(&["all", "texture", "planks", "wool", "wall", "pane", "cross", "plant", "rail", "torch", "lantern"]);
        let top = pick(&["top", "up", "end", "cap", "slab", "all", "texture", "planks", "wool"]);
        let bottom = pick(&["bottom", "down", "end", "all", "texture", "planks", "wool"]);
        let side = pick(&[
            "side", "front", "north", "wall", "pane", "all", "texture", "planks", "wool",
            "cross", "plant", "rail", "torch", "lantern", "particle",
        ]);

        // Fallback if model used custom key names
        let fallback_any = if all.is_none() && top.is_none() && side.is_none() {
            if all_pngs.contains_key(&stem) {
                Some(stem.clone())
            } else {
                merged_tex
                    .keys()
                    .find_map(|k| resolve_texture_var(k, &merged_tex))
                    .filter(|t| all_pngs.contains_key(t))
            }
        } else {
            None
        };

        let final_all = all.or(fallback_any);
        let final_side = side.or_else(|| final_all.clone());
        let final_top = top.or_else(|| final_all.clone()).or_else(|| final_side.clone());
        let final_bottom = bottom
            .or_else(|| final_all.clone())
            .or_else(|| final_top.clone())
            .or_else(|| final_side.clone());

        if final_all.is_none() && final_side.is_none() && final_top.is_none() {
            continue;
        }

        if let Some(ref t) = final_all {
            needed_stems.insert(t.clone());
        }
        if let Some(ref t) = final_top {
            needed_stems.insert(t.clone());
        }
        if let Some(ref t) = final_bottom {
            needed_stems.insert(t.clone());
        }
        if let Some(ref t) = final_side {
            needed_stems.insert(t.clone());
        }

        let shape = infer_shape(&stem, &parents);
        discovered_blocks.push(DiscoveredBlockMeta {
            id: format!("minecraft:{}", stem),
            zh_name: zh_lang.get(&stem).cloned(),
            en_name: en_lang.get(&stem).cloned(),
            shape,
            top: final_top,
            bottom: final_bottom,
            side: final_side,
            all: final_all,
        });
    }

    // Encode all needed PNGs (or all PNGs if no blockstates were present in a custom texture pack)
    let encode_all = needed_stems.is_empty() || discovered_blocks.is_empty();
    let mut textures: HashMap<String, String> = HashMap::new();
    for (stem, bytes) in all_pngs {
        if encode_all || needed_stems.contains(&stem) {
            textures.insert(
                stem,
                format!("data:image/png;base64,{}", BASE64.encode(&bytes)),
            );
        }
    }

    let has_zh_lang = !zh_lang.is_empty();
    let loaded_count = textures.len();
    let block_count = discovered_blocks.len();

    Ok(LoadedResourcePack {
        source_path: source_path.to_string(),
        source_name: source_name.to_string(),
        loaded_count,
        block_count,
        has_zh_lang,
        textures,
        discovered_blocks,
    })
}

/// Extracts block textures + parses all assets/minecraft/blockstates/*.json & models/block/*.json
pub fn load_textures_from_archive(
    archive_path: &str,
    requested_stems: &[String],
) -> Result<LoadedResourcePack, String> {
    let path = Path::new(archive_path);
    if !path.is_file() {
        return Err(format!("找不到指定的资源文件: {}", archive_path));
    }

    let file = File::open(path).map_err(|e| format!("无法打开文件: {}", e))?;
    let source_name = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("resource_pack")
        .to_string();

    let external_zh = try_load_sibling_zh_cn_lang(path);
    load_pack_from_reader(file, archive_path, &source_name, requested_stems, external_zh)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Cursor, Write};
    use zip::write::SimpleFileOptions;
    use zip::ZipWriter;

    #[test]
    fn test_jar_blockstates_models_and_zh_lang_discovery() {
        let mut buf = Cursor::new(Vec::new());
        {
            let mut zw = ZipWriter::new(&mut buf);
            let opts = SimpleFileOptions::default();

            // 1. Dummy 1x1 PNG textures
            let fake_png = [0x89u8, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a];
            zw.start_file("assets/minecraft/textures/block/cut_copper.png", opts).unwrap();
            zw.write_all(&fake_png).unwrap();
            zw.start_file("assets/minecraft/textures/block/oak_door_top.png", opts).unwrap();
            zw.write_all(&fake_png).unwrap();

            // 2. Models (including #variable inheritance)
            zw.start_file("assets/minecraft/models/block/waxed_cut_copper_stairs.json", opts).unwrap();
            zw.write_all(
                br#"{"parent":"minecraft:block/stairs","textures":{"bottom":"minecraft:block/cut_copper","top":"minecraft:block/cut_copper","side":"minecraft:block/cut_copper"}}"#,
            )
            .unwrap();

            zw.start_file("assets/minecraft/models/block/oak_door_bottom_left.json", opts).unwrap();
            zw.write_all(
                br##"{"parent":"minecraft:block/door_bottom_left","textures":{"top":"minecraft:block/oak_door_top","bottom":"#top"}}"##,
            )
            .unwrap();

            // 3. Blockstates
            zw.start_file("assets/minecraft/blockstates/waxed_cut_copper_stairs.json", opts).unwrap();
            zw.write_all(
                br#"{"variants":{"facing=east,half=bottom,shape=straight":{"model":"minecraft:block/waxed_cut_copper_stairs"}}}"#,
            )
            .unwrap();

            zw.start_file("assets/minecraft/blockstates/oak_door.json", opts).unwrap();
            zw.write_all(
                br#"{"variants":{"facing=east,half=lower,hinge=left,open=false":{"model":"minecraft:block/oak_door_bottom_left"}}}"#,
            )
            .unwrap();

            // Technical unbuildable block should be filtered out
            zw.start_file("assets/minecraft/blockstates/moving_piston.json", opts).unwrap();
            zw.write_all(br#"{"variants":{"":{"model":"minecraft:block/cut_copper"}}}"#).unwrap();

            // 4. zh_cn.json inside archive
            zw.start_file("assets/minecraft/lang/zh_cn.json", opts).unwrap();
            zw.write_all(
                r#"{"block.minecraft.waxed_cut_copper_stairs":"涂蜡切制铜楼梯","block.minecraft.oak_door":"橡木门"}"#
                    .as_bytes(),
            )
            .unwrap();

            zw.finish().unwrap();
        }

        buf.set_position(0);
        let res = load_pack_from_reader(buf, "mock.jar", "mock.jar", &[], HashMap::new())
            .expect("should parse mock jar");

        assert!(res.has_zh_lang);
        assert_eq!(res.block_count, 2);

        let copper = res
            .discovered_blocks
            .iter()
            .find(|b| b.id == "minecraft:waxed_cut_copper_stairs")
            .expect("waxed_cut_copper_stairs discovered");
        assert_eq!(copper.zh_name.as_deref(), Some("涂蜡切制铜楼梯"));
        assert_eq!(copper.shape, "stairs");
        assert_eq!(copper.side.as_deref(), Some("cut_copper"));

        let door = res
            .discovered_blocks
            .iter()
            .find(|b| b.id == "minecraft:oak_door")
            .expect("oak_door discovered");
        assert_eq!(door.zh_name.as_deref(), Some("橡木门"));
        assert_eq!(door.shape, "door");
        assert_eq!(door.bottom.as_deref(), Some("oak_door_top"));
    }
}
