const IMAGE_MIME_MAP = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  bmp: 'image/bmp',
  tif: 'image/tiff',
  tiff: 'image/tiff',
};

const getExt = (filename) => {
  const idx = filename.lastIndexOf('.');
  return idx >= 0 ? filename.slice(idx + 1).toLowerCase() : '';
};

const getBaseName = (path) => {
  const clean = path.replace(/\\/g, '/');
  const idx = clean.lastIndexOf('/');
  return idx >= 0 ? clean.slice(idx + 1) : clean;
};

const decodeFileName = (bytes, isUtf8) => {
  if (isUtf8) {
    return new TextDecoder('utf-8').decode(bytes);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('latin1').decode(bytes);
  }
};

const decompressDeflateRaw = async (compressedBytes) => {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('UNSUPPORTED_DECOMPRESSION_STREAM');
  }
  const ds = new DecompressionStream('deflate-raw');
  const stream = new Blob([compressedBytes]).stream().pipeThrough(ds);
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
};

/**
 * Giải nén tệp .zip chứa ảnh bài thi ngay trên trình duyệt (hỗ trợ Store = 0 và Deflate = 8)
 * để tải lên từng phiếu kèm thanh tiến trình 1/N, 2/N... theo thời gian thực.
 */
export async function extractImagesFromZip(zipFile) {
  const arrayBuffer = await zipFile.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);

  // Tìm End of Central Directory (EOCD) signature: 0x06054b50
  const minOffset = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      const commentLen = view.getUint16(i + 20, true);
      if (i + 22 + commentLen === bytes.length) {
        eocdOffset = i;
        break;
      }
    }
  }

  if (eocdOffset === -1) {
    throw new Error('INVALID_ZIP_EOCD');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  if (totalEntries === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    throw new Error('ZIP64_NOT_SUPPORTED_CLIENT');
  }

  const imageFiles = [];
  let ptr = cdOffset;

  for (let idx = 0; idx < totalEntries; idx += 1) {
    if (ptr + 46 > bytes.length || view.getUint32(ptr, true) !== 0x02014b50) {
      throw new Error('INVALID_CENTRAL_DIRECTORY');
    }

    const flags = view.getUint16(ptr + 8, true);
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const uncompSize = view.getUint32(ptr + 24, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localOffset = view.getUint32(ptr + 42, true);

    const nameBytes = bytes.subarray(ptr + 46, ptr + 46 + nameLen);
    const fullName = decodeFileName(nameBytes, Boolean(flags & 0x0800));
    ptr += 46 + nameLen + extraLen + commentLen;

    if (fullName.endsWith('/') || fullName.includes('__MACOSX/')) {
      continue;
    }

    const baseName = getBaseName(fullName);
    if (!baseName || baseName.startsWith('.') || baseName.startsWith('._')) {
      continue;
    }

    const ext = getExt(baseName);
    const mime = IMAGE_MIME_MAP[ext];
    if (!mime) {
      continue;
    }

    if ((flags & 0x0001) !== 0) {
      throw new Error('ENCRYPTED_ZIP');
    }
    if (compSize === 0xffffffff || uncompSize === 0xffffffff) {
      throw new Error('ZIP64_ENTRY_NOT_SUPPORTED_CLIENT');
    }
    if (method !== 0 && method !== 8) {
      throw new Error(`UNSUPPORTED_METHOD_${method}`);
    }

    if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034b50) {
      throw new Error('INVALID_LOCAL_HEADER');
    }

    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compSize;

    if (dataEnd > bytes.length) {
      throw new Error('TRUNCATED_ZIP_ENTRY');
    }

    const compressedSlice = bytes.subarray(dataStart, dataEnd);
    const outputBytes =
      method === 0 ? compressedSlice : await decompressDeflateRaw(compressedSlice);

    imageFiles.push(new File([outputBytes], baseName, { type: mime }));
  }

  imageFiles.sort((a, b) =>
    a.name.localeCompare(b.name, 'vi', { numeric: true, sensitivity: 'base' })
  );

  return imageFiles;
}

