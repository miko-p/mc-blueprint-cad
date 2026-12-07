use flate2::write::GzEncoder;
use flate2::Compression;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs::File;
use std::io::Write;
use std::time::{SystemTime, UNIX_EPOCH};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum LitematicError {
    #[error("No blocks to export")]
    EmptyExport,
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct ExportBlockEntry {
    pub x: i32,
    pub y: i32,
    pub z: i32,
    pub block_id: String,
    #[serde(default)]
    pub properties: BTreeMap<String, String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct ExportRegionInput {
    pub name: String,
    pub blocks: Vec<ExportBlockEntry>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct ExportLitematicRequest {
    pub output_path: String,
    pub name: String,
    pub author: String,
    pub description: String,
    pub mc_data_version: i32,
    pub litematic_version: i32,
    pub regions: Vec<ExportRegionInput>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ExportLitematicResult {
    pub output_path: String,
    pub total_blocks: i32,
    pub total_volume: i32,
    pub region_count: i32,
    pub size: [i32; 3],
}

// ==================== Minimal Big-Endian NBT Writer ====================
const TAG_END: u8 = 0;
const TAG_INT: u8 = 3;
const TAG_LONG: u8 = 4;
const TAG_STRING: u8 = 8;
const TAG_LIST: u8 = 9;
const TAG_COMPOUND: u8 = 10;
const TAG_LONG_ARRAY: u8 = 12;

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

    fn write_i32(&mut self, v: i32) {
        self.buf.extend_from_slice(&v.to_be_bytes());
    }

    fn write_i64(&mut self, v: i64) {
        self.buf.extend_from_slice(&v.to_be_bytes());
    }

    fn write_str_payload(&mut self, s: &str) {
        let bytes = s.as_bytes();
        let len = bytes.len() as u16;
        self.buf.extend_from_slice(&len.to_be_bytes());
        self.buf.extend_from_slice(bytes);
    }

    fn start_compound(&mut self, name: &str) {
        self.write_u8(TAG_COMPOUND);
        self.write_str_payload(name);
    }

    fn end_compound(&mut self) {
        self.write_u8(TAG_END);
    }

    fn write_int(&mut self, name: &str, v: i32) {
        self.write_u8(TAG_INT);
        self.write_str_payload(name);
        self.write_i32(v);
    }

    fn write_long(&mut self, name: &str, v: i64) {
        self.write_u8(TAG_LONG);
        self.write_str_payload(name);
        self.write_i64(v);
    }

    fn write_string(&mut self, name: &str, v: &str) {
        self.write_u8(TAG_STRING);
        self.write_str_payload(name);
        self.write_str_payload(v);
    }

    fn write_vec3_compound(&mut self, name: &str, x: i32, y: i32, z: i32) {
        self.start_compound(name);
        self.write_int("x", x);
        self.write_int("y", y);
        self.write_int("z", z);
        self.end_compound();
    }

    fn write_empty_compound_list(&mut self, name: &str) {
        self.write_u8(TAG_LIST);
        self.write_str_payload(name);
        self.write_u8(TAG_COMPOUND);
        self.write_i32(0);
    }

    fn write_long_array(&mut self, name: &str, data: &[i64]) {
        self.write_u8(TAG_LONG_ARRAY);
        self.write_str_payload(name);
        self.write_i32(data.len() as i32);
        for &val in data {
            self.write_i64(val);
        }
    }
}

/// Computes bits per palette entry according to Litematica's LitematicaBitArray rule:
/// max(2, ceil(log2(palette_size)))
pub fn compute_bits_per_entry(palette_size: usize) -> usize {
    if palette_size <= 4 {
        return 2;
    }
    let mut bits = 0usize;
    let mut cap = 1usize;
    while cap < palette_size {
        bits += 1;
        cap <<= 1;
    }
    bits.max(2)
}

/// Packs palette indices tightly across 64-bit long boundaries (LitematicaBitArray spec).
pub fn pack_block_states(indices: &[u16], bits_per_entry: usize) -> Vec<i64> {
    if indices.is_empty() {
        return vec![0i64];
    }
    let total_bits = (indices.len() as u64) * (bits_per_entry as u64);
    let long_count = total_bits.div_ceil(64) as usize;
    let mut longs = vec![0u64; long_count.max(1)];
    let mask: u64 = (1u64 << bits_per_entry) - 1;

    for (i, &val) in indices.iter().enumerate() {
        let start_bit_total = (i as u64) * (bits_per_entry as u64);
        let start_long = (start_bit_total / 64) as usize;
        let bit_offset = (start_bit_total % 64) as usize;
        let v = (val as u64) & mask;

        longs[start_long] |= v << bit_offset;
        if bit_offset + bits_per_entry > 64 {
            let spilled = 64 - bit_offset;
            longs[start_long + 1] |= v >> spilled;
        }
    }

    longs.into_iter().map(|u| u as i64).collect()
}

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
struct PaletteKey {
    block_id: String,
    properties: BTreeMap<String, String>,
}

struct PreparedRegion {
    name: String,
    min_x: i32,
    min_y: i32,
    min_z: i32,
    size_x: i32,
    size_y: i32,
    size_z: i32,
    palette: Vec<PaletteKey>,
    packed_states: Vec<i64>,
    non_air_count: i32,
}

fn prepare_region(input: &ExportRegionInput) -> Option<PreparedRegion> {
    let non_air: Vec<&ExportBlockEntry> = input
        .blocks
        .iter()
        .filter(|b| !b.block_id.is_empty() && b.block_id != "minecraft:air")
        .collect();
    if non_air.is_empty() {
        return None;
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

    let size_x = max_x - min_x + 1;
    let size_y = max_y - min_y + 1;
    let size_z = max_z - min_z + 1;
    let volume = (size_x as usize) * (size_y as usize) * (size_z as usize);

    // Index 0 is ALWAYS minecraft:air
    let mut palette: Vec<PaletteKey> = vec![PaletteKey {
        block_id: "minecraft:air".to_string(),
        properties: BTreeMap::new(),
    }];
    let mut palette_map: BTreeMap<PaletteKey, u16> = BTreeMap::new();
    palette_map.insert(palette[0].clone(), 0);

    let mut indices = vec![0u16; volume];
    for b in &non_air {
        let key = PaletteKey {
            block_id: b.block_id.clone(),
            properties: b.properties.clone(),
        };
        let pid = if let Some(&id) = palette_map.get(&key) {
            id
        } else {
            let id = palette.len() as u16;
            palette.push(key.clone());
            palette_map.insert(key, id);
            id
        };

        let lx = (b.x - min_x) as usize;
        let ly = (b.y - min_y) as usize;
        let lz = (b.z - min_z) as usize;
        // Litematica linear layout: (y * size_z + z) * size_x + x
        let idx = (ly * (size_z as usize) + lz) * (size_x as usize) + lx;
        indices[idx] = pid;
    }

    let non_air_count = indices.iter().filter(|&&id| id != 0).count() as i32;
    let bits = compute_bits_per_entry(palette.len());
    let packed_states = pack_block_states(&indices, bits);

    Some(PreparedRegion {
        name: if input.name.trim().is_empty() {
            "Main".to_string()
        } else {
            input.name.clone()
        },
        min_x,
        min_y,
        min_z,
        size_x,
        size_y,
        size_z,
        palette,
        packed_states,
        non_air_count,
    })
}

pub fn encode_litematic_bytes(
    req: &ExportLitematicRequest,
) -> Result<(Vec<u8>, ExportLitematicResult), LitematicError> {
    let mut prepared: Vec<PreparedRegion> = Vec::new();
    for r in &req.regions {
        if let Some(pr) = prepare_region(r) {
            prepared.push(pr);
        }
    }
    if prepared.is_empty() {
        return Err(LitematicError::EmptyExport);
    }

    // Deduplicate region names if needed
    let mut used_names: BTreeMap<String, usize> = BTreeMap::new();
    for r in &mut prepared {
        let base = r.name.clone();
        let entry = used_names.entry(base.clone()).or_insert(0);
        if *entry > 0 {
            r.name = format!("{}_{}", base, *entry);
        }
        *entry += 1;
    }

    let mut g_min_x = i32::MAX;
    let mut g_min_y = i32::MAX;
    let mut g_min_z = i32::MAX;
    let mut g_max_x = i32::MIN;
    let mut g_max_y = i32::MIN;
    let mut g_max_z = i32::MIN;

    let mut total_blocks = 0i32;
    let mut total_volume = 0i32;

    for r in &prepared {
        g_min_x = g_min_x.min(r.min_x);
        g_min_y = g_min_y.min(r.min_y);
        g_min_z = g_min_z.min(r.min_z);
        g_max_x = g_max_x.max(r.min_x + r.size_x - 1);
        g_max_y = g_max_y.max(r.min_y + r.size_y - 1);
        g_max_z = g_max_z.max(r.min_z + r.size_z - 1);
        total_blocks += r.non_air_count;
        total_volume += r.size_x * r.size_y * r.size_z;
    }

    let enc_x = g_max_x - g_min_x + 1;
    let enc_y = g_max_y - g_min_y + 1;
    let enc_z = g_max_z - g_min_z + 1;

    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0);

    let mut w = NbtWriter::new();
    // Root Compound (empty name)
    w.start_compound("");

    w.write_int("Version", req.litematic_version);
    w.write_int("SubVersion", 1);
    w.write_int("MinecraftDataVersion", req.mc_data_version);

    // Metadata
    w.start_compound("Metadata");
    w.write_string("Name", &req.name);
    w.write_string("Author", &req.author);
    w.write_string("Description", &req.description);
    w.write_vec3_compound("EnclosingSize", enc_x, enc_y, enc_z);
    w.write_int("RegionCount", prepared.len() as i32);
    w.write_int("TotalBlocks", total_blocks);
    w.write_int("TotalVolume", total_volume);
    w.write_long("TimeCreated", now_ms);
    w.write_long("TimeModified", now_ms);
    w.end_compound();

    // Regions
    w.start_compound("Regions");
    for r in &prepared {
        w.start_compound(&r.name);
        w.write_vec3_compound(
            "Position",
            r.min_x - g_min_x,
            r.min_y - g_min_y,
            r.min_z - g_min_z,
        );
        w.write_vec3_compound("Size", r.size_x, r.size_y, r.size_z);

        // BlockStatePalette (List of Compound)
        w.write_u8(TAG_LIST);
        w.write_str_payload("BlockStatePalette");
        w.write_u8(TAG_COMPOUND);
        w.write_i32(r.palette.len() as i32);
        for p in &r.palette {
            w.write_string("Name", &p.block_id);
            if !p.properties.is_empty() {
                w.start_compound("Properties");
                for (k, v) in &p.properties {
                    w.write_string(k, v);
                }
                w.end_compound();
            }
            w.end_compound();
        }

        w.write_long_array("BlockStates", &r.packed_states);
        w.write_empty_compound_list("Entities");
        w.write_empty_compound_list("TileEntities");
        w.write_empty_compound_list("PendingBlockTicks");
        w.write_empty_compound_list("PendingFluidTicks");

        w.end_compound();
    }
    w.end_compound();

    // End root
    w.end_compound();

    // Compress with Gzip
    let mut encoder = GzEncoder::new(Vec::new(), Compression::default());
    encoder.write_all(&w.buf)?;
    let compressed = encoder.finish()?;

    let result = ExportLitematicResult {
        output_path: req.output_path.clone(),
        total_blocks,
        total_volume,
        region_count: prepared.len() as i32,
        size: [enc_x, enc_y, enc_z],
    };

    Ok((compressed, result))
}

pub fn write_litematic_file(
    req: &ExportLitematicRequest,
) -> Result<ExportLitematicResult, LitematicError> {
    let (bytes, result) = encode_litematic_bytes(req)?;
    let mut file = File::create(&req.output_path)?;
    file.write_all(&bytes)?;
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::read::GzDecoder;
    use std::io::Read;

    fn unpack_block_states(longs: &[i64], count: usize, bits_per_entry: usize) -> Vec<u16> {
        let mask: u64 = (1u64 << bits_per_entry) - 1;
        let mut out = Vec::with_capacity(count);
        for i in 0..count {
            let start_bit_total = (i as u64) * (bits_per_entry as u64);
            let start_long = (start_bit_total / 64) as usize;
            let bit_offset = (start_bit_total % 64) as usize;
            let mut val = ((longs[start_long] as u64) >> bit_offset) & mask;
            if bit_offset + bits_per_entry > 64 {
                let spilled = 64 - bit_offset;
                val |= ((longs[start_long + 1] as u64) << spilled) & mask;
            }
            out.push(val as u16);
        }
        out
    }

    #[test]
    fn test_bits_per_entry_calculation() {
        assert_eq!(compute_bits_per_entry(1), 2);
        assert_eq!(compute_bits_per_entry(2), 2);
        assert_eq!(compute_bits_per_entry(4), 2);
        assert_eq!(compute_bits_per_entry(5), 3);
        assert_eq!(compute_bits_per_entry(8), 3);
        assert_eq!(compute_bits_per_entry(9), 4);
        assert_eq!(compute_bits_per_entry(16), 4);
        assert_eq!(compute_bits_per_entry(17), 5);
    }

    #[test]
    fn test_bit_packing_roundtrip_across_64bit_boundaries() {
        // Test 2, 3, 4, 5, 7, 9 bits — especially odd bit widths that straddle 64-bit boundaries
        for bits in [2usize, 3, 4, 5, 7, 9] {
            let max_val = (1u16 << bits) - 1;
            let count = 257;
            let indices: Vec<u16> = (0..count).map(|i| ((i * 7 + 3) as u16) & max_val).collect();
            let packed = pack_block_states(&indices, bits);
            let unpacked = unpack_block_states(&packed, count, bits);
            assert_eq!(indices, unpacked, "mismatch at bits_per_entry={}", bits);
        }
    }

    #[test]
    fn test_encode_litematic_gzip_and_nbt_header() {
        let req = ExportLitematicRequest {
            output_path: "test.litematic".to_string(),
            name: "TestTower".to_string(),
            author: "Tester".to_string(),
            description: "Unit test structure".to_string(),
            mc_data_version: 4189,
            litematic_version: 7,
            regions: vec![
                ExportRegionInput {
                    name: "Frame".to_string(),
                    blocks: vec![
                        ExportBlockEntry {
                            x: 0,
                            y: 0,
                            z: 0,
                            block_id: "minecraft:stone_bricks".to_string(),
                            properties: BTreeMap::new(),
                        },
                        ExportBlockEntry {
                            x: 2,
                            y: 3,
                            z: 1,
                            block_id: "minecraft:oak_planks".to_string(),
                            properties: BTreeMap::new(),
                        },
                    ],
                },
                ExportRegionInput {
                    name: "Roof".to_string(),
                    blocks: vec![ExportBlockEntry {
                        x: 1,
                        y: 4,
                        z: 1,
                        block_id: "minecraft:deepslate_tiles".to_string(),
                        properties: BTreeMap::new(),
                    }],
                },
            ],
        };

        let (gz_bytes, res) = encode_litematic_bytes(&req).expect("encode should succeed");
        assert_eq!(res.total_blocks, 3);
        assert_eq!(res.region_count, 2);
        assert_eq!(res.size, [3, 5, 2]);
        // Gzip magic header
        assert_eq!(gz_bytes[0], 0x1f);
        assert_eq!(gz_bytes[1], 0x8b);

        // Decompress and verify root compound + key tags exist
        let mut dec = GzDecoder::new(&gz_bytes[..]);
        let mut raw = Vec::new();
        dec.read_to_end(&mut raw).expect("gzip decode");
        assert_eq!(raw[0], TAG_COMPOUND);
        assert_eq!(raw[1], 0);
        assert_eq!(raw[2], 0);

        let raw_str = String::from_utf8_lossy(&raw);
        assert!(raw_str.contains("MinecraftDataVersion"));
        assert!(raw_str.contains("BlockStatePalette"));
        assert!(raw_str.contains("minecraft:air"));
        assert!(raw_str.contains("minecraft:stone_bricks"));
        assert!(raw_str.contains("minecraft:deepslate_tiles"));
    }
}
