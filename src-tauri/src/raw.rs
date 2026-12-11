use crate::deck::days_from_civil;
use image::metadata::Orientation as ImageOrientation;
use image::RgbImage;
use raw_files::{Orientation, PreviewFormat, RawFile};
use std::path::Path;

pub struct Meta {
    pub width: u32,
    pub height: u32,
    pub taken: Option<i64>,
    pub camera: Option<String>,
    pub image: RgbImage,
}

pub struct Preview {
    pub bytes: Vec<u8>,
    pub orientation: u16,
}

fn orient(o: Orientation) -> ImageOrientation {
    match o {
        Orientation::NoTransforms => ImageOrientation::NoTransforms,
        Orientation::FlipHorizontal => ImageOrientation::FlipHorizontal,
        Orientation::Rotate180 => ImageOrientation::Rotate180,
        Orientation::FlipVertical => ImageOrientation::FlipVertical,
        Orientation::Rotate90FlipH => ImageOrientation::Rotate90FlipH,
        Orientation::Rotate90 => ImageOrientation::Rotate90,
        Orientation::Rotate270FlipH => ImageOrientation::Rotate270FlipH,
        Orientation::Rotate270 => ImageOrientation::Rotate270,
    }
}

fn taken_ms(t: raw_files::DateTime) -> i64 {
    let days = days_from_civil(t.year() as i64, t.month() as i64, t.day() as i64);
    ((days * 24 + t.hour() as i64) * 60 + t.minute() as i64) * 60_000 + t.second() as i64 * 1000 + (t.nanosecond() / 1_000_000) as i64
}

pub fn read(path: &Path) -> Result<Meta, String> {
    let mut file = RawFile::open(path).map_err(|e| e.to_string())?;
    let previews = file.previews();
    let small = previews
        .iter()
        .filter(|p| p.format() == PreviewFormat::Jpeg && p.size().width.max(p.size().height) >= 500)
        .min_by_key(|p| p.byte_len())
        .or_else(|| previews.iter().min_by_key(|p| p.byte_len()))
        .copied()
        .ok_or_else(|| "в файле нет встроенного превью".to_string())?;
    let large = file
        .largest_preview()
        .filter(|p| p.format() == PreviewFormat::Jpeg)
        .unwrap_or(small);
    let (mut width, mut height) = (large.size().width, large.size().height);
    if large.orientation().swaps_dimensions() {
        std::mem::swap(&mut width, &mut height);
    }
    let taken = file.metadata().capture_time().map(taken_ms);
    let camera = file.metadata().camera().display_name();
    let bytes = file.read_preview(&small).map_err(|e| e.to_string())?;
    let mut img = image::load_from_memory(&bytes).map_err(|e| e.to_string())?;
    img.apply_orientation(orient(small.orientation()));
    Ok(Meta { width, height, taken, camera, image: img.to_rgb8() })
}

pub fn preview(path: &Path) -> Result<Preview, String> {
    let mut file = RawFile::open(path).map_err(|e| e.to_string())?;
    let p = file
        .previews()
        .iter()
        .filter(|p| p.format() == PreviewFormat::Jpeg)
        .max_by_key(|p| p.size().width as u64 * p.size().height as u64)
        .copied()
        .ok_or_else(|| "в файле нет встроенного JPEG".to_string())?;
    let bytes = file.read_preview(&p).map_err(|e| e.to_string())?;
    Ok(Preview { bytes, orientation: p.orientation().to_exif() })
}

fn app1(orientation: u16) -> [u8; 36] {
    let mut out = [0u8; 36];
    out[0] = 0xFF;
    out[1] = 0xE1;
    out[2] = 0x00;
    out[3] = 0x22;
    out[4..10].copy_from_slice(b"Exif\0\0");
    out[10..12].copy_from_slice(b"II");
    out[12] = 0x2A;
    out[13] = 0x00;
    out[14..18].copy_from_slice(&8u32.to_le_bytes());
    out[18..20].copy_from_slice(&1u16.to_le_bytes());
    out[20..22].copy_from_slice(&0x0112u16.to_le_bytes());
    out[22..24].copy_from_slice(&3u16.to_le_bytes());
    out[24..28].copy_from_slice(&1u32.to_le_bytes());
    out[28..30].copy_from_slice(&orientation.to_le_bytes());
    out[30..34].copy_from_slice(&[0, 0, 0, 0]);
    out
}

pub fn oriented_jpeg(jpeg: &[u8], orientation: u16) -> Vec<u8> {    if orientation <= 1 || jpeg.len() < 4 || jpeg[0] != 0xFF || jpeg[1] != 0xD8 {
        return jpeg.to_vec();
    }
    let mut out = Vec::with_capacity(jpeg.len() + 36);
    out.extend_from_slice(&jpeg[..2]);
    out.extend_from_slice(&app1(orientation));
    let mut i = 2;
    while i + 4 <= jpeg.len() && jpeg[i] == 0xFF {
        let marker = jpeg[i + 1];
        if marker == 0xDA || marker == 0xD9 || marker == 0x00 {
            break;
        }
        if marker == 0x01 || (0xD0..=0xD8).contains(&marker) {
            out.extend_from_slice(&jpeg[i..i + 2]);
            i += 2;
            continue;
        }
        let len = u16::from_be_bytes([jpeg[i + 2], jpeg[i + 3]]) as usize;
        if len < 2 || i + 2 + len > jpeg.len() {
            break;
        }
        let exif = marker == 0xE1 && jpeg[i + 4..i + 2 + len].starts_with(b"Exif\0\0");
        if !exif {
            out.extend_from_slice(&jpeg[i..i + 2 + len]);
        }
        i += 2 + len;
    }
    out.extend_from_slice(&jpeg[i..]);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[ignore]
    fn reads_the_nef_folder() {
        let dir = Path::new(r"E:\ЯндексДиск\RAW");
        if !dir.is_dir() {
            return;
        }
        let mut names: Vec<_> = std::fs::read_dir(dir).unwrap().filter_map(|e| e.ok().map(|e| e.path())).collect();
        names.sort();
        let m = read(&names[0]).unwrap();
        assert_eq!((m.width, m.height), (4928, 3264));
        assert_eq!(m.camera.as_deref(), Some("NIKON D5100"));
        assert_eq!(m.image.dimensions(), (570, 375));
        let portrait = read(&dir.join("DSC_2502.NEF")).unwrap();
        assert_eq!((portrait.width, portrait.height), (3264, 4928));
        assert_eq!(portrait.image.dimensions(), (375, 570));
        let p = preview(&dir.join("DSC_2502.NEF")).unwrap();
        assert_eq!(p.orientation, 8);
        assert!(p.bytes.starts_with(&[0xFF, 0xD8, 0xFF]));
        let turned = oriented_jpeg(&p.bytes, p.orientation);
        assert_eq!(&turned[..2], &[0xFF, 0xD8]);
        assert_ne!(turned, p.bytes);
    }

    #[test]
    fn turns_exif_away_and_keeps_the_image() {
        let mut jpeg = vec![0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x04, 0x00, 0x00, 0xFF, 0xDA, 0x00, 0x02, 0x11, 0x22, 0xFF, 0xD9];
        let with_exif = {
            let mut e = vec![0xFF, 0xD8, 0xFF, 0xE1, 0x00, 0x0A, b'E', b'x', b'i', b'f', 0, 0, 1, 2];
            e.extend_from_slice(&jpeg[2..]);
            e
        };
        let out = oriented_jpeg(&with_exif, 6);
        assert!(out.windows(6).any(|w| w == b"Exif\0\0"));
        assert_eq!(out.iter().filter(|b| **b == 0xE1).count(), 1);
        assert_eq!(out.iter().filter(|b| **b == 0xE0).count(), 1);
        assert!(out.ends_with(&jpeg[2..]));
        assert_eq!(oriented_jpeg(&jpeg, 1), jpeg);
        jpeg[0] = 0;
        assert_eq!(oriented_jpeg(&jpeg, 8), jpeg);
    }
}
