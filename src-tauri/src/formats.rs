use crate::litematic::{ExportBlockEntry, ExportRegionInput};
use flate2::read::GzDecoder;
use flate2::write::GzEncoder;
use flate2::Compression;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs::File;
use std::io::{Cursor, Read, Write};
use std::path::Path;

// ==================== Shared Export / Import Structs ====================

#[derive(Debug, Clone, Deserialize)]
pub struct ExportMultiFormatRequest {
    pub output_path: String,
    pub format: String, // "schem" | "nbt"
    pub name: String,
    pub author: String,
    pub mc_data_version: i32,
    pub blocks: Vec<ExportBlockEntry>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ExportMultiFormatResult {
    pub output_path: String,
    pub format: String,
    pub total_blocks: usize,
    pub size: [i32; 3],
}

#[derive(Debug, Clone, Serialize)]
pub struct ImportedBlueprintResult {
    pub source_name: String,
    pub format: String,
    pub total_blocks: usize,
    pub regions: Vec<ExportRegionInput>,
}

// ==================== Minimal Full Big-Endian NBT AST & Parser ====================

const TAG_END: u8 = 0;
const TAG_BYTE: u8 = 1;
const TAG_SHORT: u8 = 2;
const TAG_INT: u8 = 3;
const TAG_LONG: u8 = 4;
const TAG_FLOAT: u8 = 5;
const TAG_DOUBLE: u8 = 6;
const TAG_BYTE_ARRAY: u8 = 7;
const TAG_STRING: u8 = 8;
const TAG_LIST: u8 = 9;
const TAG_COMPOUND: u8 = 10;
const TAG_INT_ARRAY: u8 = 11;
const TAG_LONG_ARRAY: u8 = 12;

#[allow(dead_code)]
#[derive(Debug, Clone)]
enum NbtTag {
    Byte(i8),
    Short(i16),
    Int(i32),
    Long(i64),
    Float(f32),
    Double(f64),
    ByteArray(Vec<u8>),
    String(String),
    List(Vec<NbtTag>),
    Compound(BTreeMap<String, NbtTag>),
    IntArray(Vec<i32>),
    LongArray(Vec<i64>),
}

impl NbtTag {
    fn as_compound(&self) -> Option<&BTreeMap<String, NbtTag>> {
        if let NbtTag::Compound(m) = self {
            Some(m)
        } else {
            None
        }
    }

    fn as_list(&self) -> Option<&[NbtTag]> {
        if let NbtTag::List(v) = self {
            Some(v)
        } else {
            None
        }
    }

    fn as_int(&self) -> Option<i32> {
        match self {
            NbtTag::Int(v) => Some(*v),
            NbtTag::Short(v) => Some(*v as i32),
            NbtTag::Byte(v) => Some(*v as i32),
            _ => None,
        }
    }

    fn as_str(&self) -> Option<&str> {
        if let NbtTag::String(s) = self {
            Some(s.as_str())
        } else {
            None
        }
    }

    fn as_long_array(&self) -> Option<&[i64]> {
        if let NbtTag::LongArray(v) = self {
            Some(v)
        } else {
            None
        }
    }
}

struct NbtReader<'a> {
    cur: Cursor<&'a [u8]>,
}

impl<'a> NbtReader<'a> {
    fn new(data: &'a [u8]) -> Self {
        Self {
            cur: Cursor::new(data),
        }
    }

    fn read_u8(&mut self) -> Result<u8, String> {
        let mut b = [0u8; 1];
        self.cur.read_exact(&mut b).map_err(|e| e.to_string())?;
        Ok(b[0])
    }

    fn read_i16(&mut self) -> Result<i16, String> {
        let mut b = [0u8; 2];
        self.cur.read_exact(&mut b).map_err(|e| e.to_string())?;
        Ok(i16::from_be_bytes(b))
    }

    fn read_i32(&mut self) -> Result<i32, String> {
        let mut b = [0u8; 4];
        self.cur.read_exact(&mut b).map_err(|e| e.to_string())?;
        Ok(i32::from_be_bytes(b))
    }

    fn read_i64(&mut self) -> Result<i64, String> {
        let mut b = [0u8; 8];
        self.cur.read_exact(&mut b).map_err(|e| e.to_string())?;
        Ok(i64::from_be_bytes(b))
    }

    fn read_string(&mut self) -> Result<String, String> {
        let len = self.read_i16()? as u16 as usize;
        let mut buf = vec![0u8; len];
        self.cur.read_exact(&mut buf).map_err(|e| e.to_string())?;
        Ok(String::from_utf8_lossy(&buf).to_string())
    }

    fn read_payload(&mut self, tag_type: u8) -> Result<NbtTag, String> {
        match tag_type {
            TAG_BYTE => Ok(NbtTag::Byte(self.read_u8()? as i8)),
            TAG_SHORT => Ok(NbtTag::Short(self.read_i16()?)),
            TAG_INT => Ok(NbtTag::Int(self.read_i32()?)),
            TAG_LONG => Ok(NbtTag::Long(self.read_i64()?)),
            TAG_FLOAT => {
                let mut b = [0u8; 4];
                self.cur.read_exact(&mut b).map_err(|e| e.to_string())?;
                Ok(NbtTag::Float(f32::from_be_bytes(b)))
            }
            TAG_DOUBLE => {
                let mut b = [0u8; 8];
                self.cur.read_exact(&mut b).map_err(|e| e.to_string())?;
                Ok(NbtTag::Double(f64::from_be_bytes(b)))
            }
            TAG_BYTE_ARRAY => {
                let len = self.read_i32()?.max(0) as usize;
                let mut buf = vec![0u8; len];
                self.cur.read_exact(&mut buf).map_err(|e| e.to_string())?;
                Ok(NbtTag::ByteArray(buf))
            }
            TAG_STRING => Ok(NbtTag::String(self.read_string()?)),
            TAG_LIST => {
                let elem_type = self.read_u8()?;
                let len = self.read_i32()?.max(0) as usize;
                let mut items = Vec::with_capacity(len);
                for _ in 0..len {
                    if elem_type == TAG_END {
                        break;
                    }
                    items.push(self.read_payload(elem_type)?);
                }
                Ok(NbtTag::List(items))
            }
            TAG_COMPOUND => {
                let mut map = BTreeMap::new();
                loop {
                    let t = self.read_u8()?;
                    if t == TAG_END {
                        break;
                    }
                    let name = self.read_string()?;
                    let val = self.read_payload(t)?;
                    map.insert(name, val);
                }
                Ok(NbtTag::Compound(map))
            }
            TAG_INT_ARRAY => {
                let len = self.read_i32()?.max(0) as usize;
                let mut items = Vec::with_capacity(len);
                for _ in 0..len {
                    items.push(self.read_i32()?);
                }
                Ok(NbtTag::IntArray(items))
            }
            TAG_LONG_ARRAY => {
                let len = self.read_i32()?.max(0) as usize;
                let mut items = Vec::with_capacity(len);
                for _ in 0..len {
                    items.push(self.read_i64()?);
                }
                Ok(NbtTag::LongArray(items))
            }
            other => Err(format!("未知 NBT Tag 类型: {}", other)),
        }
    }

    fn read_root(&mut self) -> Result<NbtTag, String> {
        let root_type = self.read_u8()?;
        if root_type != TAG_COMPOUND {
            return Err(format!("无效 NBT 根类型: {}", root_type));
        }
        let _root_name = self.read_string()?;
        self.read_payload(TAG_COMPOUND)
    }
}

struct NbtWriter {
    buf: Vec<u8>,
}

impl NbtWriter {
    fn new() -> Self {
        Self {
            buf: Vec::with_capacity(4096),
        }
    }

    fn write_u8(&mut self, v: u8) {
        self.buf.push(v);
    }

    fn write_i16(&mut self, v: i16) {
        self.buf.extend_from_slice(&v.to_be_bytes());
    }

    fn write_i32(&mut self, v: i32) {
        self.buf.extend_from_slice(&v.to_be_bytes());
    }

    fn write_str_payload(&mut self, s: &str) {
        let b = s.as_bytes();
        self.buf.extend_from_slice(&(b.len() as u16).to_be_bytes());
        self.buf.extend_from_slice(b);
    }

    fn start_compound(&mut self, name: &str) {
        self.write_u8(TAG_COMPOUND);
        self.write_str_payload(name);
    }

    fn end_compound(&mut self) {
        self.write_u8(TAG_END);
    }

    fn write_short(&mut self, name: &str, v: i16) {
        self.write_u8(TAG_SHORT);
        self.write_str_payload(name);
        self.write_i16(v);
    }

    fn write_int(&mut self, name: &str, v: i32) {
        self.write_u8(TAG_INT);
        self.write_str_payload(name);
        self.write_i32(v);
    }

    fn write_string(&mut self, name: &str, v: &str) {
        self.write_u8(TAG_STRING);
        self.write_str_payload(name);
        self.write_str_payload(v);
    }

    fn write_byte_array(&mut self, name: &str, data: &[u8]) {
        self.write_u8(TAG_BYTE_ARRAY);
        self.write_str_payload(name);
        self.write_i32(data.len() as i32);
        self.buf.extend_from_slice(data);
    }

    fn write_int_array(&mut self, name: &str, data: &[i32]) {
        self.write_u8(TAG_INT_ARRAY);
        self.write_str_payload(name);
        self.write_i32(data.len() as i32);
        for &v in data {
            self.write_i32(v);
        }
    }

    fn write_int_list(&mut self, name: &str, data: &[i32]) {
        self.write_u8(TAG_LIST);
        self.write_str_payload(name);
        self.write_u8(TAG_INT);
        self.write_i32(data.len() as i32);
        for &v in data {
            self.write_i32(v);
        }
    }

    fn write_empty_compound_list(&mut self, name: &str) {
        self.write_u8(TAG_LIST);
        self.write_str_payload(name);
        self.write_u8(TAG_COMPOUND);
        self.write_i32(0);
    }
}

fn format_block_state_str(block_id: &str, props: &BTreeMap<String, String>) -> String {
    if props.is_empty() {
        return block_id.to_string();
    }
    let inner: Vec<String> = props.iter().map(|(k, v)| format!("{}={}", k, v)).collect();
    format!("{}[{}]", block_id, inner.join(","))
}

fn write_varint(out: &mut Vec<u8>, mut val: u32) {
    loop {
        let mut byte = (val & 0x7F) as u8;
        val >>= 7;
        if val != 0 {
            byte |= 0x80;
        }
        out.push(byte);
        if val == 0 {
            break;
        }
    }
}

// ==================== Export: Sponge Schematic (.schem v2) ====================

pub fn encode_sponge_schem(
    req: &ExportMultiFormatRequest,
) -> Result<(Vec<u8>, ExportMultiFormatResult), String> {
    let non_air: Vec<&ExportBlockEntry> = req
        .blocks
        .iter()
        .filter(|b| !b.block_id.is_empty() && b.block_id != "minecraft:air")
        .collect();
    if non_air.is_empty() {
        return Err("没有可导出的方块".to_string());
    }

    let mut min_x = i32::MAX;
    let mut min_y = i32::MAX;
    let mut min_z = i32::MAX;
    let mut max_x = i32::MIN;
    let mut max_y = i32::MIN;
    let mut max_z = i32::MIN;
    for b in &non_air {
        min_x = min_x.min(b.x);
        min_y = min_y.min(b.y);
        min_z = min_z.min(b.z);
        max_x = max_x.max(b.x);
        max_y = max_y.max(b.y);
        max_z = max_z.max(b.z);
    }

    let width = max_x - min_x + 1;
    let height = max_y - min_y + 1;
    let length = max_z - min_z + 1;
    let volume = (width as usize) * (height as usize) * (length as usize);

    let mut palette: BTreeMap<String, i32> = BTreeMap::new();
    palette.insert("minecraft:air".to_string(), 0);
    let mut grid = vec![0u32; volume];

    for b in &non_air {
        let key = format_block_state_str(&b.block_id, &b.properties);
        let next_id = palette.len() as i32;
        let pid = *palette.entry(key).or_insert(next_id) as u32;
        let lx = (b.x - min_x) as usize;
        let ly = (b.y - min_y) as usize;
        let lz = (b.z - min_z) as usize;
        // Sponge v2 order: (y * Length + z) * Width + x
        let idx = (ly * (length as usize) + lz) * (width as usize) + lx;
        grid[idx] = pid;
    }

    let mut block_data = Vec::with_capacity(volume);
    for pid in grid {
        write_varint(&mut block_data, pid);
    }

    let mut w = NbtWriter::new();
    w.start_compound("Schematic");
    w.write_int("Version", 2);
    w.write_int("DataVersion", req.mc_data_version);
    w.write_short("Width", width as i16);
    w.write_short("Height", height as i16);
    w.write_short("Length", length as i16);
    w.write_int_array("Offset", &[0, 0, 0]);

    w.start_compound("Metadata");
    w.write_string("Name", &req.name);
    w.write_string("Author", &req.author);
    w.end_compound();

    w.write_int("PaletteMax", palette.len() as i32);
    w.start_compound("Palette");
    for (state_str, id) in &palette {
        w.write_int(state_str, *id);
    }
    w.end_compound();

    w.write_byte_array("BlockData", &block_data);
    w.write_empty_compound_list("BlockEntities");
    w.write_empty_compound_list("Entities");
    w.end_compound();

    let mut gz = GzEncoder::new(Vec::new(), Compression::default());
    gz.write_all(&w.buf).map_err(|e| e.to_string())?;
    let bytes = gz.finish().map_err(|e| e.to_string())?;

    Ok((
        bytes,
        ExportMultiFormatResult {
            output_path: req.output_path.clone(),
            format: "schem".to_string(),
            total_blocks: non_air.len(),
            size: [width, height, length],
        },
    ))
}

// ==================== Export: Vanilla Minecraft Structure (.nbt) ====================

pub fn encode_vanilla_nbt(
    req: &ExportMultiFormatRequest,
) -> Result<(Vec<u8>, ExportMultiFormatResult), String> {
    let non_air: Vec<&ExportBlockEntry> = req
        .blocks
        .iter()
        .filter(|b| !b.block_id.is_empty() && b.block_id != "minecraft:air")
        .collect();
    if non_air.is_empty() {
        return Err("没有可导出的方块".to_string());
    }

    let mut min_x = i32::MAX;
    let mut min_y = i32::MAX;
    let mut min_z = i32::MAX;
    let mut max_x = i32::MIN;
    let mut max_y = i32::MIN;
    let mut max_z = i32::MIN;
    for b in &non_air {
        min_x = min_x.min(b.x);
        min_y = min_y.min(b.y);
        min_z = min_z.min(b.z);
        max_x = max_x.max(b.x);
        max_y = max_y.max(b.y);
        max_z = max_z.max(b.z);
    }

    let sx = max_x - min_x + 1;
    let sy = max_y - min_y + 1;
    let sz = max_z - min_z + 1;

    let mut palette_vec: Vec<(String, BTreeMap<String, String>)> = Vec::new();
    let mut palette_idx: BTreeMap<String, i32> = BTreeMap::new();
    let mut block_entries: Vec<([i32; 3], i32)> = Vec::with_capacity(non_air.len());

    for b in &non_air {
        let key = format_block_state_str(&b.block_id, &b.properties);
        let pid = if let Some(&id) = palette_idx.get(&key) {
            id
        } else {
            let id = palette_vec.len() as i32;
            palette_vec.push((b.block_id.clone(), b.properties.clone()));
            palette_idx.insert(key, id);
            id
        };
        block_entries.push(([b.x - min_x, b.y - min_y, b.z - min_z], pid));
    }

    let mut w = NbtWriter::new();
    w.start_compound("");
    w.write_int("DataVersion", req.mc_data_version);
    w.write_int_list("size", &[sx, sy, sz]);

    // palette: List<Compound>
    w.write_u8(TAG_LIST);
    w.write_str_payload("palette");
    w.write_u8(TAG_COMPOUND);
    w.write_i32(palette_vec.len() as i32);
    for (bid, props) in &palette_vec {
        w.write_string("Name", bid);
        if !props.is_empty() {
            w.start_compound("Properties");
            for (k, v) in props {
                w.write_string(k, v);
            }
            w.end_compound();
        }
        w.end_compound();
    }

    // blocks: List<Compound>
    w.write_u8(TAG_LIST);
    w.write_str_payload("blocks");
    w.write_u8(TAG_COMPOUND);
    w.write_i32(block_entries.len() as i32);
    for (pos, state) in &block_entries {
        w.write_int_list("pos", pos);
        w.write_int("state", *state);
        w.end_compound();
    }

    w.write_empty_compound_list("entities");
    w.end_compound();

    let mut gz = GzEncoder::new(Vec::new(), Compression::default());
    gz.write_all(&w.buf).map_err(|e| e.to_string())?;
    let bytes = gz.finish().map_err(|e| e.to_string())?;

    Ok((
        bytes,
        ExportMultiFormatResult {
            output_path: req.output_path.clone(),
            format: "nbt".to_string(),
            total_blocks: non_air.len(),
            size: [sx, sy, sz],
        },
    ))
}

pub fn write_multi_format_file(
    req: &ExportMultiFormatRequest,
) -> Result<ExportMultiFormatResult, String> {
    let (bytes, res) = match req.format.as_str() {
        "schem" => encode_sponge_schem(req)?,
        "nbt" => encode_vanilla_nbt(req)?,
        other => return Err(format!("不支持的导出格式: {}", other)),
    };
    let mut f = File::create(&req.output_path).map_err(|e| format!("无法创建文件: {}", e))?;
    f.write_all(&bytes).map_err(|e| e.to_string())?;
    Ok(res)
}

// ==================== Import: .litematic & .nbt Blueprints ====================

fn decompress_if_gzip(raw: &[u8]) -> Result<Vec<u8>, String> {
    if raw.len() >= 2 && raw[0] == 0x1f && raw[1] == 0x8b {
        let mut dec = GzDecoder::new(raw);
        let mut out = Vec::new();
        dec.read_to_end(&mut out)
            .map_err(|e| format!("Gzip 解压失败: {}", e))?;
        Ok(out)
    } else {
        Ok(raw.to_vec())
    }
}

fn parse_palette_compound(tag: &NbtTag) -> (String, BTreeMap<String, String>) {
    let mut name = "minecraft:air".to_string();
    let mut props = BTreeMap::new();
    if let Some(m) = tag.as_compound() {
        if let Some(n) = m.get("Name").and_then(|v| v.as_str()) {
            name = n.to_string();
        }
        if let Some(p_map) = m.get("Properties").and_then(|v| v.as_compound()) {
            for (k, v) in p_map {
                if let Some(sv) = v.as_str() {
                    props.insert(k.clone(), sv.to_string());
                }
            }
        }
    }
    (name, props)
}

fn read_vec3(tag: Option<&NbtTag>) -> [i32; 3] {
    if let Some(m) = tag.and_then(|t| t.as_compound()) {
        let x = m.get("x").and_then(|v| v.as_int()).unwrap_or(0);
        let y = m.get("y").and_then(|v| v.as_int()).unwrap_or(0);
        let z = m.get("z").and_then(|v| v.as_int()).unwrap_or(0);
        [x, y, z]
    } else {
        [0, 0, 0]
    }
}

fn unpack_litematic_states(longs: &[i64], count: usize, bits: usize) -> Vec<usize> {
    let mask: u64 = (1u64 << bits) - 1;
    let mut out = Vec::with_capacity(count);
    for i in 0..count {
        let start_bit_total = (i as u64) * (bits as u64);
        let start_long = (start_bit_total / 64) as usize;
        let bit_offset = (start_bit_total % 64) as usize;
        if start_long >= longs.len() {
            out.push(0);
            continue;
        }
        let mut val = ((longs[start_long] as u64) >> bit_offset) & mask;
        if bit_offset + bits > 64 && start_long + 1 < longs.len() {
            let spilled = 64 - bit_offset;
            val |= ((longs[start_long + 1] as u64) << spilled) & mask;
        }
        out.push(val as usize);
    }
    out
}

pub fn parse_blueprint_bytes(
    raw_bytes: &[u8],
    source_name: &str,
) -> Result<ImportedBlueprintResult, String> {
    let nbt_bytes = decompress_if_gzip(raw_bytes)?;
    let mut reader = NbtReader::new(&nbt_bytes);
    let root = reader.read_root()?;
    let root_map = root
        .as_compound()
        .ok_or_else(|| "NBT 根节点不是 Compound".to_string())?;

    // Case 1: Litematica (.litematic)
    if let Some(regions_map) = root_map.get("Regions").and_then(|t| t.as_compound()) {
        let mut imported_regions: Vec<ExportRegionInput> = Vec::new();
        let mut total_blocks = 0usize;

        for (region_name, r_tag) in regions_map {
            let r_map = match r_tag.as_compound() {
                Some(m) => m,
                None => continue,
            };
            let pos = read_vec3(r_map.get("Position"));
            let size = read_vec3(r_map.get("Size"));

            let sx = size[0].abs();
            let sy = size[1].abs();
            let sz = size[2].abs();
            if sx == 0 || sy == 0 || sz == 0 {
                continue;
            }
            // Handle negative Litematica region sizes gracefully
            let origin_x = if size[0] < 0 { pos[0] + size[0] + 1 } else { pos[0] };
            let origin_y = if size[1] < 0 { pos[1] + size[1] + 1 } else { pos[1] };
            let origin_z = if size[2] < 0 { pos[2] + size[2] + 1 } else { pos[2] };

            let palette_tags = r_map
                .get("BlockStatePalette")
                .and_then(|t| t.as_list())
                .ok_or_else(|| format!("Region {} 缺少 BlockStatePalette", region_name))?;
            let palette: Vec<(String, BTreeMap<String, String>)> = palette_tags
                .iter()
                .map(parse_palette_compound)
                .collect();
            let longs = r_map
                .get("BlockStates")
                .and_then(|t| t.as_long_array())
                .ok_or_else(|| format!("Region {} 缺少 BlockStates", region_name))?;

            let volume = (sx as usize) * (sy as usize) * (sz as usize);
            let bits = crate::litematic::compute_bits_per_entry(palette.len());
            let indices = unpack_litematic_states(longs, volume, bits);

            let mut blocks: Vec<ExportBlockEntry> = Vec::new();
            for ly in 0..(sy as usize) {
                for lz in 0..(sz as usize) {
                    for lx in 0..(sx as usize) {
                        let idx = (ly * (sz as usize) + lz) * (sx as usize) + lx;
                        let pid = indices[idx];
                        if let Some((bid, props)) = palette.get(pid) {
                            if bid != "minecraft:air" && bid != "minecraft:cave_air" {
                                blocks.push(ExportBlockEntry {
                                    x: origin_x + (lx as i32),
                                    y: origin_y + (ly as i32),
                                    z: origin_z + (lz as i32),
                                    block_id: bid.clone(),
                                    properties: props.clone(),
                                });
                            }
                        }
                    }
                }
            }

            total_blocks += blocks.len();
            imported_regions.push(ExportRegionInput {
                name: region_name.clone(),
                blocks,
            });
        }

        return Ok(ImportedBlueprintResult {
            source_name: source_name.to_string(),
            format: "litematic".to_string(),
            total_blocks,
            regions: imported_regions,
        });
    }

    // Case 2: Vanilla Structure (.nbt)
    if let (Some(pal_list), Some(blk_list)) = (
        root_map.get("palette").and_then(|t| t.as_list()),
        root_map.get("blocks").and_then(|t| t.as_list()),
    ) {
        let palette: Vec<(String, BTreeMap<String, String>)> =
            pal_list.iter().map(parse_palette_compound).collect();
        let mut blocks: Vec<ExportBlockEntry> = Vec::new();

        for b_tag in blk_list {
            let b_map = match b_tag.as_compound() {
                Some(m) => m,
                None => continue,
            };
            let state_idx = b_map.get("state").and_then(|v| v.as_int()).unwrap_or(0) as usize;
            let pos_list = match b_map.get("pos").and_then(|v| v.as_list()) {
                Some(l) if l.len() >= 3 => l,
                _ => continue,
            };
            let x = pos_list[0].as_int().unwrap_or(0);
            let y = pos_list[1].as_int().unwrap_or(0);
            let z = pos_list[2].as_int().unwrap_or(0);
            if let Some((bid, props)) = palette.get(state_idx) {
                if bid != "minecraft:air" {
                    blocks.push(ExportBlockEntry {
                        x,
                        y,
                        z,
                        block_id: bid.clone(),
                        properties: props.clone(),
                    });
                }
            }
        }

        let total_blocks = blocks.len();
        return Ok(ImportedBlueprintResult {
            source_name: source_name.to_string(),
            format: "nbt".to_string(),
            total_blocks,
            regions: vec![ExportRegionInput {
                name: source_name.to_string(),
                blocks,
            }],
        });
    }

    Err("无法识别该 NBT 结构，请确认选择的是标准 .litematic 或 Minecraft 原版 .nbt 结构文件".to_string())
}

pub fn import_blueprint_file(path: &str) -> Result<ImportedBlueprintResult, String> {
    let p = Path::new(path);
    let bytes = std::fs::read(p).map_err(|e| format!("读取蓝图文件失败: {}", e))?;
    let source_name = p
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Imported")
        .to_string();
    parse_blueprint_bytes(&bytes, &source_name)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::litematic::{encode_litematic_bytes, ExportLitematicRequest};

    #[test]
    fn test_litematic_export_then_import_roundtrip_with_properties() {
        let mut stair_props = BTreeMap::new();
        stair_props.insert("facing".to_string(), "east".to_string());
        stair_props.insert("half".to_string(), "top".to_string());

        let req = ExportLitematicRequest {
            output_path: "roundtrip.litematic".to_string(),
            name: "RoundTrip".to_string(),
            author: "Test".to_string(),
            description: "Test".to_string(),
            mc_data_version: 4189,
            litematic_version: 7,
            regions: vec![ExportRegionInput {
                name: "WallLayer".to_string(),
                blocks: vec![
                    ExportBlockEntry {
                        x: 2,
                        y: 1,
                        z: 3,
                        block_id: "minecraft:stone_brick_stairs".to_string(),
                        properties: stair_props.clone(),
                    },
                    ExportBlockEntry {
                        x: 4,
                        y: 2,
                        z: 5,
                        block_id: "minecraft:oak_planks".to_string(),
                        properties: BTreeMap::new(),
                    },
                ],
            }],
        };

        let (gz, _) = encode_litematic_bytes(&req).expect("encode litematic");
        let imported = parse_blueprint_bytes(&gz, "RoundTrip").expect("import litematic");

        assert_eq!(imported.format, "litematic");
        assert_eq!(imported.total_blocks, 2);
        assert_eq!(imported.regions.len(), 1);
        assert_eq!(imported.regions[0].name, "WallLayer");

        let stair = imported.regions[0]
            .blocks
            .iter()
            .find(|b| b.block_id == "minecraft:stone_brick_stairs")
            .expect("stair should exist");
        assert_eq!(stair.properties.get("facing").map(|s| s.as_str()), Some("east"));
        assert_eq!(stair.properties.get("half").map(|s| s.as_str()), Some("top"));
    }

    #[test]
    fn test_vanilla_nbt_roundtrip_and_sponge_schem_encoding() {
        let mut props = BTreeMap::new();
        props.insert("axis".to_string(), "x".to_string());
        let req = ExportMultiFormatRequest {
            output_path: "out.nbt".to_string(),
            format: "nbt".to_string(),
            name: "Beam".to_string(),
            author: "Tester".to_string(),
            mc_data_version: 4189,
            blocks: vec![
                ExportBlockEntry {
                    x: 1,
                    y: 0,
                    z: 2,
                    block_id: "minecraft:spruce_log".to_string(),
                    properties: props,
                },
                ExportBlockEntry {
                    x: 2,
                    y: 0,
                    z: 2,
                    block_id: "minecraft:stone_bricks".to_string(),
                    properties: BTreeMap::new(),
                },
            ],
        };

        let (nbt_gz, nbt_res) = encode_vanilla_nbt(&req).expect("encode vanilla nbt");
        assert_eq!(nbt_res.size, [2, 1, 1]);

        let imported = parse_blueprint_bytes(&nbt_gz, "Beam").expect("import vanilla nbt");
        assert_eq!(imported.format, "nbt");
        assert_eq!(imported.total_blocks, 2);
        let log = imported.regions[0]
            .blocks
            .iter()
            .find(|b| b.block_id == "minecraft:spruce_log")
            .expect("log exists");
        assert_eq!(log.properties.get("axis").map(|s| s.as_str()), Some("x"));

        // Sponge .schem v2 encoding check
        let mut schem_req = req.clone();
        schem_req.format = "schem".to_string();
        let (schem_gz, schem_res) = encode_sponge_schem(&schem_req).expect("encode schem");
        assert_eq!(schem_res.total_blocks, 2);
        assert_eq!(schem_gz[0], 0x1f);
        assert_eq!(schem_gz[1], 0x8b);
    }
}
