// the url of the file behind the url of a page of GitHub, e.g. of the address
// bar: github.com/<owner>/<repo>/blob/<ref>/<path> is a page around the file,
// other urls are as they are (also used by the playground of the site)
export const sourceUrl = text => {
    const url = new URL(text);
    const [, owner, repo, kind, ...rest] = url.pathname.split('/');
    if (['github.com', 'www.github.com'].includes(url.hostname) && ['blob', 'raw'].includes(kind) && rest.length > 1)
        return `https://raw.githubusercontent.com/${[owner, repo, ...rest].join('/')}`;
    return url.href;
};
