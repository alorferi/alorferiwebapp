<?php

// plssrv hosts both sites. Dispatch only anonymous public lookups through the
// Laravel HTTP kernel so visibility checks and API throttling stay in effect.
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;

function profileEndpoint(string $uri): ?string
{
    $path = explode('?', $uri, 2)[0];
    if (stripos($path, '%2f') !== false) {
        return null;
    }
    $path = rawurldecode($path);
    if (preg_match('~^/(libraries|users)/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})/?$~iD', $path, $parts)) {
        return strtolower($parts[1].'/'.$parts[2]);
    }
    if (!preg_match('~^/([\pL\pN_][\pL\pM\pN_.-]{0,254})/?$~uD', $path, $parts)) {
        return null;
    }
    return 'profiles/'.rawurlencode($parts[1]);
}

function publicProfile(string $backend, string $endpoint): ?array
{
    define('LARAVEL_START', microtime(true));
    require $backend.'/vendor/autoload.php';
    $app = require $backend.'/bootstrap/app.php';
    $kernel = $app->make(Kernel::class);
    $request = Request::create('https://dash.alorferi.com/api/public/'.$endpoint, 'GET', [], [], [], [
        'HTTP_ACCEPT' => 'application/json',
        'REMOTE_ADDR' => $_SERVER['REMOTE_ADDR'],
    ]);
    $response = $kernel->handle($request);
    $kernel->terminate($request, $response);
    if (!$response->isOk()) {
        return null;
    }
    return json_decode($response->getContent(), true)['data'] ?? null;
}

function profileHead(array $profile): string
{
    $data = $profile['attributes'];
    $title = $data['name'].' | Alor Feri';
    $reader = $profile['type'] === 'User';
    $description = ($data['tagline'] ?? '') ?: ($reader ? 'আলোর ফেরীতে পাঠকের প্রোফাইল' : 'আলোর ফেরী • পাঠাগারভিত্তিক সামাজিক যোগাযোগমাধ্যম');
    $escape = static fn ($s) => htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $head = '<title>'.$escape($title).'</title>'.PHP_EOL
        .'<link rel="canonical" href="'.$escape($data['canonical_url']).'">'.PHP_EOL;
    $shared = ['title' => $title, 'description' => $description, 'image' => $data['image_url']];
    $og = $shared + ['url' => $data['canonical_url'], 'type' => $reader ? 'profile' : 'website',
        'site_name' => 'Alor Feri', 'image:width' => '512', 'image:height' => '512'];
    foreach ($og as $key => $value) {
        $head .= '<meta property="og:'.$key.'" content="'.$escape($value).'">'.PHP_EOL;
    }
    foreach ($shared + ['card' => 'summary'] as $key => $value) {
        $head .= '<meta name="twitter:'.$key.'" content="'.$escape($value).'">'.PHP_EOL;
    }
    return $head;
}

$root = $_SERVER['DOCUMENT_ROOT'];
$html = file_get_contents($root.'/index.html');
$endpoint = profileEndpoint($_SERVER['REQUEST_URI']);
if ($endpoint && in_array($_SERVER['REQUEST_METHOD'], ['GET', 'HEAD'], true)) {
    try {
        $profile = publicProfile(dirname($root).'/alorferibackend', $endpoint);
        if ($profile) {
            $html = str_replace('<title>Alor Feri</title>', profileHead($profile), $html);
        }
    } catch (Throwable $error) {
        error_log('Alor Feri profile preview unavailable: '.get_class($error));
    }
}
header('Content-Type: text/html; charset=UTF-8');
header('Cache-Control: no-store');
echo $html;
