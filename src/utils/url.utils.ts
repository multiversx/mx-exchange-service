// Encodes one URL path segment or query value; rejects dot segments.
export function encodeUrlComponent(value: unknown): string {
    if (value === null || value === undefined) {
        throw new Error('Missing URL component');
    }
    const text = String(value);
    if (text === '' || text === '.' || text === '..') {
        throw new Error('Invalid URL component');
    }
    return encodeURIComponent(text);
}

// Arrays become comma lists: each item encoded, commas kept literal.
function encodeUrlValue(value: unknown): string {
    if (!Array.isArray(value)) {
        return encodeUrlComponent(value);
    }
    if (value.length === 0) {
        throw new Error('Missing URL component');
    }
    return value.map(encodeUrlComponent).join(',');
}

// Tag for resource URLs: every interpolated value is encoded.
export function urlPath(
    strings: TemplateStringsArray,
    ...values: unknown[]
): string {
    return strings.reduce(
        (path, part, index) =>
            index < values.length
                ? path + part + encodeUrlValue(values[index])
                : path + part,
        '',
    );
}
