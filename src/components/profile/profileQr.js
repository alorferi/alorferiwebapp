import qrcode from "qrcode-generator";

export function profileQr(url) {
    try {
        const code = qrcode(0, "M");
        code.addData(url);
        code.make();
        return code.createDataURL(6, 24);
    } catch {
        // Very long Unicode handles can exceed QR capacity after URL encoding.
        return "";
    }
}
