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

// Tag for resource URLs: every interpolated value is encoded.
export function urlPath(
    strings: TemplateStringsArray,
    ...values: unknown[]
): string {
    return strings.reduce(
        (path, part, index) =>
            index < values.length
                ? path + part + encodeUrlComponent(values[index])
                : path + part,
        '',
    );
}
