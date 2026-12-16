<?php

use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;

/** Never forward visitor cookies, authorization, proxy headers or request bodies. */
function readerRequest(string $backend, string $endpoint): array
{
    defined('LARAVEL_START') || define('LARAVEL_START', microtime(true));
    require_once $backend.'/vendor/autoload.php';
    $app = require $backend.'/bootstrap/app.php';
    $kernel = $app->make(Kernel::class);
    $request = Request::create('https://dash.alorferi.com/api/public/'.$endpoint, 'GET', [], [], [], [
        'HTTP_ACCEPT' => 'application/json',
        'REMOTE_ADDR' => $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1',
    ]);
    $response = $kernel->handle($request);
    $kernel->terminate($request, $response);
    return [$response->getStatusCode(), $response->getContent(), $response->headers->get('Content-Type')];
}

function readerDocument(string $html, array $page, string $uri): string
{
    // Remove only SEO-owned tags. Preserve assets, viewport, CSP and other head tags.
    $html = preg_replace('~<title\b[^>]*>.*?</title>|<meta\b[^>]*(?:name=["\'](?:description|robots|twitter:[^"\']*)["\']|property=["\']og:[^"\']*["\'])[^>]*>|<link\b[^>]*rel=["\']canonical["\'][^>]*>|<script\b[^>]*type=["\']application/ld\+json["\'][^>]*>.*?</script>~is', '', $html);
    $html = str_replace('</head>', $page['head']."\n</head>", $html);
    $html = preg_replace('~<noscript\b[^>]*>.*?</noscript>~is', '', $html);
    $html = str_replace('<div id="app-root"></div>', '<div id="app-root">'.$page['html'].'</div>', $html);
    $bootstrap = json_encode(['uri' => $uri, 'status' => $page['status'], 'metadata' => $page['metadata'], 'bootstrap' => $page['bootstrap']],
        JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    return str_replace('</body>', '<script id="reader-bootstrap" type="application/json">'.$bootstrap.'</script></body>', $html);
}

function readerBackendRoot(): string
{
    return $_SERVER['ALORFERI_BACKEND_ROOT'] ?? '/var/www/html/aflsrc/alorferibackend';
}

function serveReader(): void
{
    header('Cache-Control: no-store');
    header('Content-Type: text/html; charset=UTF-8');
    $head = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'HEAD';
    if (!in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET', 'HEAD'], true)) {
        http_response_code(405);
        header('Allow: GET, HEAD');
        return;
    }
    $root = $_SERVER['DOCUMENT_ROOT'];
    $uri = $_SERVER['REQUEST_URI'];
    $path = parse_url($uri, PHP_URL_PATH);
    if ($path === '/robots.txt') {
        header('Content-Type: text/plain; charset=UTF-8');
        if (!$head) echo "User-agent: *\nAllow: /\nSitemap: https://alorferi.com/sitemap.xml\n";
        return;
    }
    try {
        $sitemap = $path === '/sitemap.xml' || preg_match('~^/sitemaps/(pages|libraries-[1-9][0-9]{0,5})\.xml$~D', $path);
        $endpoint = $sitemap ? ltrim($path, '/') : 'reader-page?path='.rawurlencode($uri);
        [$status, $body, $type] = readerRequest(readerBackendRoot(), $endpoint);
        if ($sitemap) {
            http_response_code($status === 200 ? 200 : ($status === 404 ? 404 : 503));
            header('Content-Type: '.($status === 200 ? 'application/xml; charset=UTF-8' : 'text/plain; charset=UTF-8'));
            if ($status !== 200) header('X-Robots-Tag: noindex');
            if ($status !== 200 && $status !== 404) header('Retry-After: 60');
            if (!$head) echo $status === 200 ? $body : 'Sitemap unavailable';
            return;
        }
        $page = json_decode($body, true, 512, JSON_THROW_ON_ERROR);
        if (!isset($page['head'], $page['html'], $page['metadata'], $page['bootstrap'], $page['status'])) {
            throw new RuntimeException('Invalid anonymous page response');
        }
        if ($page['status'] === 301 && !empty($page['redirect']) && str_starts_with($page['redirect'], 'https://alorferi.com/')) {
            header('Location: '.$page['redirect'], true, 301);
            return;
        }
        http_response_code($page['status']);
        if ($page['status'] === 503) header('Retry-After: 60');
        if (!$head) echo readerDocument(file_get_contents($root.'/index.html'), $page, $uri);
    } catch (Throwable $error) {
        error_log('Alor Feri reader SEO unavailable: '.get_class($error));
        http_response_code(503);
        header('Retry-After: 60');
        header('X-Robots-Tag: noindex');
        if (!$head) echo '<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Alor Feri</title></head><body><h1>সাময়িকভাবে অনুপলব্ধ</h1><p>কিছুক্ষণ পরে আবার চেষ্টা করুন।</p></body></html>';
    }
}

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    serveReader();
}
