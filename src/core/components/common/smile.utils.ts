import { AxiosRequestConfig } from "axios";

declare const require: any;

export const SMILE_CONTENT_TYPE = 'application/x-jackson-smile';

let smileLib: any;
// lazy load: smile-js is only needed (and loaded) when a Smile request is made
const getSmileLib = () => smileLib || (smileLib = require('smile-js'));

export const isSmileMediaType = (contentType?: any): boolean =>
    typeof contentType === 'string' && contentType.split(';')[0].trim().toLowerCase() === SMILE_CONTENT_TYPE;

const getHeader = (headers: any, name: string): any => {
    if (!headers) return undefined;
    if (typeof headers.get === 'function') return headers.get(name);
    const key = Object.keys(headers).find(k => k.toLowerCase() === name);
    return key ? headers[key] : undefined;
};

const isBinary = (val: any) => val instanceof ArrayBuffer || ArrayBuffer.isView(val);

const toUint8Array = (val: ArrayBuffer | ArrayBufferView): Uint8Array =>
    val instanceof ArrayBuffer ? new Uint8Array(val) : new Uint8Array(val.buffer, val.byteOffset, val.byteLength);

// binary formats are kept as ArrayBuffer, never decoded to text
const BINARY_MEDIA_TYPES = [
    // Images
    'image/',

    // Audio
    'audio/',

    // Video
    'video/',

    // Fonts
    'font/',

    // Generic binary
    'application/octet-stream',

    // Documents
    'application/pdf',
    'application/msword',
    'application/vnd.ms-excel',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-word.document.macroEnabled.12',
    'application/vnd.ms-excel.sheet.macroEnabled.12',
    'application/vnd.ms-powerpoint.presentation.macroEnabled.12',

    // OpenDocument
    'application/vnd.oasis.opendocument.text',
    'application/vnd.oasis.opendocument.spreadsheet',
    'application/vnd.oasis.opendocument.presentation',

    // Archives and compression
    'application/zip',
    'application/gzip',
    'application/x-gzip',
    'application/x-tar',
    'application/x-7z-compressed',
    'application/x-rar-compressed',
    'application/vnd.rar',
    'application/x-bzip',
    'application/x-bzip2',
    'application/x-xz',
    'application/x-compress',
    'application/zstd',

    // Binary serialization
    'application/x-protobuf',
    'application/protobuf',
    'application/vnd.google.protobuf',
    'application/cbor',
    'application/msgpack',
    'application/x-msgpack',

    // Executables and runtime formats
    'application/wasm',
    'application/java-archive',
    'application/x-executable',
    'application/x-shockwave-flash',
    'application/vnd.android.package-archive',

    // Other binary formats
    'application/epub+zip',
    'application/x-apple-diskimage',
    'application/x-iso9660-image'
];


const mayBeBinary = (contentType?: any): boolean => {
    const type = typeof contentType === 'string' ? contentType.split(';')[0].trim().toLowerCase() : '';
    return BINARY_MEDIA_TYPES.some(t => t.endsWith('/') ? type.startsWith(t) : type === t);
};

const isSmileContentType = (config: AxiosRequestConfig): boolean => isSmileMediaType(getHeader(config.headers, 'content-type'));

const acceptsSmile = (config: AxiosRequestConfig): boolean => {
    const accept = getHeader(config.headers, 'accept');
    return typeof accept === 'string' && accept.split(',').some(isSmileMediaType);
};

export const isSmileRequest = (config: AxiosRequestConfig): boolean => isSmileContentType(config) || acceptsSmile(config);

// Content-Type Smile: encodes the body; Accept Smile: asks for a binary response, so a Smile response can be decoded
export const prepareSmileRequest = (config: AxiosRequestConfig): AxiosRequestConfig => {
    const data = config.data;
    const method = (config.method || 'GET').toUpperCase();
    if (isSmileContentType(config) && !['GET', 'HEAD'].includes(method) && data !== undefined && data !== null && data !== ''
        && !isBinary(data) && !(data instanceof Blob) && !(data instanceof FormData)) {
        let value = data;
        if (typeof data === 'string') {
            try { value = JSON.parse(data) } catch (e) { /* not JSON: encode as a string */ }
        }
        try {
            const bytes: Uint8Array = getSmileLib().encode(value);
            // axios sends view.buffer, so send an exact-length ArrayBuffer
            config.data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
            config.responseType = 'arraybuffer';
        } catch (e: any) {
            throw new Error(`Failed to encode the request body as Smile: ${e?.message}`);
        }
    }
    if (acceptsSmile(config)) config.responseType = 'arraybuffer';
    return config;
};

const toTextOrJson = (bytes: Uint8Array): any => {
    const text = new TextDecoder('utf-8').decode(bytes);
    try { return JSON.parse(text) } catch (e) { return text }
};

// Smile response: decoded. Binary formats (images, pdf, ...) and non-binary data: returned unmodified.
// Any other binary response (e.g. JSON/XML to a Smile request): back to JSON/text, as axios returns by default
export const normalizeSmileResponse = (response: any) => {
    if (!response || !isBinary(response.data)) return response;
    const contentType = getHeader(response.headers, 'content-type');
    const bytes = toUint8Array(response.data);
    if (isSmileMediaType(contentType)) {
        try {
            response.data = bytes.length ? getSmileLib().decode(bytes) : '';
        } catch (e) {
            console.warn('Failed to decode Smile response, falling back to text', e);
            response.data = toTextOrJson(bytes);
        }
    } else if (!mayBeBinary(contentType)) {
        response.data = bytes.length ? toTextOrJson(bytes) : '';
    }
    return response;
};
