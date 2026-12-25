// Only the server can decide if a username belongs to this profile.
// Never use a login identifier or follow an absolute URL supplied by a record.
export function profilePath(record, library = false) {
    const name = record?.public_username;
    if (name && /^[\p{L}\p{N}_][\p{L}\p{M}\p{N}_.-]{0,254}$/u.test(name) && /\p{L}/u.test(name)) {
        return "/" + encodeURIComponent(name);
    }
    return (library ? "/libraries/" : "/users/") + encodeURIComponent(record.id);
}

// A scan on another device must also work when the site runs on localhost.
export function profileShareUrl(record, library = false) {
    return "https://alorferi.com" + profilePath(record, library);
}

export function myProfilePath(user) {
    return user?.public_username ? profilePath(user) : "/users/me";
}

export function canonicalProfile(route, record, library = false) {
    if (!record || record.public_username === undefined) return null;
    if (!record.public_username && route.name !== "unique-name") return null;
    const path = profilePath(record, library);
    if (route.path === path) return null;
    const query = { ...route.query };
    if (route.name === "library-about") query.tab = "about";
    return { path, query, hash: route.hash };
}

export function memberProfilePath(member) {
    return '/libraries/' + encodeURIComponent(member.library_id) + '/members/' + encodeURIComponent(member.id);
}
