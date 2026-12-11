/** Match the server's contact identity rules without changing display/input values. */
export function contactIdentity(value) {
    const trimmed = value.trim();
    const mobile = trimmed.replace(/[ -]/g, '').match(/^(?:\+?88)?(01[0-9]{9}(?:#[1-9])?)$/);
    return mobile ? '+88' + mobile[1] : trimmed.toLowerCase();
}

export function sameContact(left, right) {
    return contactIdentity(left) === contactIdentity(right);
}
