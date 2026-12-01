$ts = Get-Date -Format 'yyyyMMddHHmmss'
$email = "smoke_$ts@test.local"
$pwd = 'SmokePass!123'
$base = 'http://localhost:5000'
$adminKey = 'local-admin-key-crypto-2026'
$out = [ordered]@{}
Add-Type -AssemblyName System.Net.Http

try {
  $regBody = @{ email=$email; password=$pwd; name='Smoke User'; country='US' } | ConvertTo-Json
  $reg = Invoke-RestMethod -Uri "$base/auth/register" -Method POST -ContentType 'application/json' -Body $regBody -TimeoutSec 15
  $out.register = @{ ok = $true; uid = $reg.user.uid; email = $reg.user.email }

  $loginBody = @{ email=$email; password=$pwd } | ConvertTo-Json
  $login = Invoke-RestMethod -Uri "$base/auth/login" -Method POST -ContentType 'application/json' -Body $loginBody -TimeoutSec 15
  $out.login = @{ ok = $true; uid = $login.user.uid }

  $verifyBody = @{ uid=$reg.user.uid } | ConvertTo-Json
  $verify = Invoke-RestMethod -Uri "$base/auth/verify-email" -Method POST -ContentType 'application/json' -Body $verifyBody -TimeoutSec 15
  $out.verifyEmail = @{ ok = $true; emailVerified = $verify.user.emailVerified }

  $dbPath = "smoke/$ts"
  $putBody = @{ value = @{ step='put'; amount=1 } } | ConvertTo-Json -Depth 5
  Invoke-RestMethod -Uri "$base/db?path=$([uri]::EscapeDataString($dbPath))" -Method PUT -ContentType 'application/json' -Body $putBody -TimeoutSec 15 | Out-Null
  $dbGet = Invoke-RestMethod -Uri "$base/db?path=$([uri]::EscapeDataString($dbPath))" -Method GET -TimeoutSec 15
  $patchBody = @{ value = @{ patched = $true } } | ConvertTo-Json -Depth 5
  $dbPatch = Invoke-RestMethod -Uri "$base/db?path=$([uri]::EscapeDataString($dbPath))" -Method PATCH -ContentType 'application/json' -Body $patchBody -TimeoutSec 15
  Invoke-RestMethod -Uri "$base/db?path=$([uri]::EscapeDataString($dbPath))" -Method DELETE -TimeoutSec 15 | Out-Null
  $dbAfter = Invoke-RestMethod -Uri "$base/db?path=$([uri]::EscapeDataString($dbPath))" -Method GET -TimeoutSec 15
  $out.dbCrud = @{ ok = $true; initial = $dbGet.value; patched = $dbPatch.value; afterDelete = $dbAfter.value }

  $pushBody = @{ value = @{ message='hello'; at=$ts } } | ConvertTo-Json -Depth 5
  $push = Invoke-RestMethod -Uri "$base/db/push?path=chat/smoke" -Method POST -ContentType 'application/json' -Body $pushBody -TimeoutSec 15
  $out.dbPush = @{ ok = $true; key = $push.key; path = $push.path }

  $setup2fa = Invoke-RestMethod -Uri "$base/2fa/setup?email=$([uri]::EscapeDataString($email))" -Method GET -TimeoutSec 15
  $verify2faBody = @{ email=$email; token='000000' } | ConvertTo-Json
  $verify2fa = Invoke-RestMethod -Uri "$base/2fa/verify" -Method POST -ContentType 'application/json' -Body $verify2faBody -TimeoutSec 15
  $out.twofa = @{ ok = $true; hasSecret = [bool]$setup2fa.secret; verifiedWithDummyToken = $verify2fa.verified }

  $tmpDir = Join-Path $env:TEMP "kyc_smoke_$ts"
  New-Item -ItemType Directory -Path $tmpDir -Force | Out-Null
  $pngA = Join-Path $tmpDir 'id.png'
  $pngB = Join-Path $tmpDir 'ssc.png'
  [byte[]]$pngBytes = 137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1,0,0,0,1,8,2,0,0,0,144,119,83,222,0,0,0,12,73,68,65,84,8,153,99,248,15,4,0,9,251,3,253,160,44,206,53,0,0,0,0,73,69,78,68,174,66,96,130
  [IO.File]::WriteAllBytes($pngA, $pngBytes)
  [IO.File]::WriteAllBytes($pngB, $pngBytes)

  $httpClient = New-Object System.Net.Http.HttpClient
  $multipart = New-Object System.Net.Http.MultipartFormDataContent
  $multipart.Add((New-Object System.Net.Http.StringContent('Smoke User')), 'fullName')
  $multipart.Add((New-Object System.Net.Http.StringContent($email)), 'email')
  $multipart.Add((New-Object System.Net.Http.StringContent('5551112222')), 'phone')
  $multipart.Add((New-Object System.Net.Http.StringContent('1991-01-01')), 'dob')
  $multipart.Add((New-Object System.Net.Http.StringContent('123 Test St')), 'address')
  $multipart.Add((New-Object System.Net.Http.StringContent('1234')), 'ssn')

  $idBytes = [System.IO.File]::ReadAllBytes($pngA)
  $idContent = New-Object System.Net.Http.ByteArrayContent(,$idBytes)
  $idContent.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse('image/png')
  $multipart.Add($idContent, 'driversLicense', 'id.png')

  $sscBytes = [System.IO.File]::ReadAllBytes($pngB)
  $sscContent = New-Object System.Net.Http.ByteArrayContent(,$sscBytes)
  $sscContent.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse('image/png')
  $multipart.Add($sscContent, 'ssc', 'ssc.png')

  $kycRespRaw = $httpClient.PostAsync("$base/kyc/submit", $multipart).Result
  if (-not $kycRespRaw.IsSuccessStatusCode) {
    throw "KYC submit failed: $([int]$kycRespRaw.StatusCode) $($kycRespRaw.Content.ReadAsStringAsync().Result)"
  }
  $kycSubmit = $kycRespRaw.Content.ReadAsStringAsync().Result | ConvertFrom-Json
  $kycStatus = Invoke-RestMethod -Uri "$base/kyc/status/$([uri]::EscapeDataString($email))" -Method GET -TimeoutSec 15
  $out.kycUser = @{ ok = $true; submit = $kycSubmit.success; status = $kycStatus.kycStatus }

  $adminHeaders = @{ 'x-admin-key' = $adminKey }
  $adminAll = Invoke-RestMethod -Uri "$base/admin/kyc/all" -Method GET -Headers $adminHeaders -TimeoutSec 15
  $verifyBody2 = @{ email=$email; status='verified'; message='approved in smoke test' } | ConvertTo-Json
  $adminVerify = Invoke-RestMethod -Uri "$base/admin/kyc/verify" -Method POST -ContentType 'application/json' -Headers $adminHeaders -Body $verifyBody2 -TimeoutSec 15
  $noteBody = @{ email=$email; note='admin note smoke test' } | ConvertTo-Json
  $adminNote = Invoke-RestMethod -Uri "$base/admin/kyc/note" -Method POST -ContentType 'application/json' -Headers $adminHeaders -Body $noteBody -TimeoutSec 15
  $deleteBody = @{ email=$email } | ConvertTo-Json
  $adminDelete = Invoke-RestMethod -Uri "$base/admin/kyc/delete" -Method POST -ContentType 'application/json' -Headers $adminHeaders -Body $deleteBody -TimeoutSec 15

  $statusAfterDelete = $null
  try {
    $statusAfterDelete = Invoke-RestMethod -Uri "$base/kyc/status/$([uri]::EscapeDataString($email))" -Method GET -TimeoutSec 10
  } catch {
    $statusAfterDelete = 'not_found'
  }

  $out.kycAdmin = @{
    ok = $true
    listed = [bool]($adminAll.PSObject.Properties.Name -contains $email)
    verified = $adminVerify.success
    noted = $adminNote.success
    deleted = $adminDelete.success
    statusAfterDelete = $statusAfterDelete
  }

  $out.overall = 'PASS'
}
catch {
  $out.overall = 'FAIL'
  $out.error = $_.Exception.Message
  if ($_.ErrorDetails.Message) { $out.errorBody = $_.ErrorDetails.Message }
}

$out | ConvertTo-Json -Depth 8
