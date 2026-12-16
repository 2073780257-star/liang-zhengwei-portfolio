param(
    [Parameter(Mandatory = $true)][string]$UnsignedApk,
    [Parameter(Mandatory = $true)][string]$SignedApk,
    [Parameter(Mandatory = $true)][string]$JavaPath,
    [string]$SigningDirectory = (Join-Path $env:USERPROFILE 'Documents\Codex\homeform-signing-private')
)

$ErrorActionPreference = 'Stop'
$store = Join-Path $SigningDirectory 'homeform-release.p12'
$passwordFile = Join-Path $SigningDirectory 'password.dpapi'
$signer = Join-Path $SigningDirectory 'apksigner.jar'
foreach ($file in @($UnsignedApk, $JavaPath, $store, $passwordFile, $signer)) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing file: $file" }
}
$secret = Get-Content -LiteralPath $passwordFile | ConvertTo-SecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try {
    $env:HOMEFORM_LOCAL_SIGN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    & $JavaPath -jar $signer sign --ks $store --ks-type PKCS12 --ks-key-alias homeform `
        --ks-pass env:HOMEFORM_LOCAL_SIGN_PASSWORD --key-pass env:HOMEFORM_LOCAL_SIGN_PASSWORD `
        --v4-signing-enabled false --out $SignedApk $UnsignedApk
    if ($LASTEXITCODE -ne 0) { throw 'APK signing failed' }
    & $JavaPath -jar $signer verify --verbose --print-certs $SignedApk
    if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed' }
} finally {
    Remove-Item Env:HOMEFORM_LOCAL_SIGN_PASSWORD -ErrorAction SilentlyContinue
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $secret.Dispose()
}
