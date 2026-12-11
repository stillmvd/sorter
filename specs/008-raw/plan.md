# Implementation Plan: RAW в колоде

**Branch**: `feat/raw-photos` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

## Summary

NEF виден как фото. Метаданные и миниатюра берутся из встроенного превью 570×375 (`raw-files`), полный кадр
отдаётся браузеру как встроенный JPEG 4928×3264 с подменённым EXIF-поворотом. Сенсорные данные не читаются,
копий на диске нет. Сайдкары едут с NEF.

## Technical Context

**Language/Version**: Rust 1.100 (edition 2024), TypeScript 7, React 19
**Primary Dependencies**: Tauri 2, `raw-files 0.10` (pure Rust, MIT/Apache), `image 0.25`
**Storage**: SQLite; кэш миниатюр `<data>/cache/<card_id>/0.jpg` (320 px)
**Testing**: `cargo test --release --lib` (через `pnpm run check`), CDP-прогон dev на `E:\ЯндексДиск\RAW`
**Target Platform**: Windows 10/11 x64
**Performance Goals**: 1778 NEF проявить ≤ 2 мин; вход в колоду ≤ 5 с; кадр — чтение ~1 МБ
**Constraints**: EXIF-поворот обязателен для 890 портретных кадров; файлы пользователя только перемещаются
**Scale/Scope**: 1778 NEF / 29,3 ГБ в проверочной папке

## Decisions

- `raw::read` — маленькое превью ≥ 500 px по ширине (у D5100 570×375) для `phash`, `sharp`, `look` и кэша 320.
  Полное разрешение для сведений — из самого большого превью (4928×3264), с поворотом.
- `media::serve` для `.nef/.nrw/.arw` открывает NEF, читает самый большой JPEG, при необходимости заменяет
  Exif-сегмент на свой с `Orientation`; браузер поворачивает сам (проверено в WebView2).
- `develop::status`: колода считается готовой, когда проявлены кадры; досчёт подсказок идёт фоном.
- `moves`: у `move_item` появилась колонка `extras` (JSON пар from/to); в журнале одна строка, сайдкары
  переезжают и возвращаются вместе с NEF, имена получают тот же суффикс.
- `raw-files` сейчас даёт NEF/NRW/ARW; расширение списка — отдельная задача, интерфейс `raw::read/preview` не меняется.

## Structure

```text
src-tauri/src/raw.rs       # чтение превью, EXIF-поворот, вставка Orientation
src-tauri/src/photo.rs     # raw::read → PhotoMeta
src-tauri/src/media.rs     # отдача JPEG-превью из RAW
src-tauri/src/deck.rs      # RAW_EXT в фото и media_name
src-tauri/src/develop.rs   # ошибка RAW, готовность колоды при досчёте подсказок
src-tauri/src/moves.rs     # сайдкары в ходах, откате, отмене, восстановлении
src-tauri/src/db.rs        # move_item.extras
src/lib/ipc.ts             # isPhotoPath/isRawPath
src/components/deck/Facts.tsx  # NEF · RAW
```

## Verification

1. `cargo test --release --lib` + `tsc --noEmit` + clippy `-D warnings`.
2. CDP: `add_roots` на папку RAW → 1778 фото; проявка; `deck_window` — размеры/поворот/камера.
3. CDP-скриншоты: горизонтальный DSC_2501 и портретный DSC_2502.
4. Юнит-тесты ходов: NEF + XMP/DOP едут вместе, суффикс `(2)`, отмена возвращает.
5. Перезапуск dev: колода открывается без повторной проявки.
