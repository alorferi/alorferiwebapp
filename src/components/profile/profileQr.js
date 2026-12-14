import qrcode from "qrcode-generator";

export function profileQr(url) {
    const code = qrcode(0, "M");
    code.addData(url);
    code.make();
    return code.createDataURL(6, 24);
}
