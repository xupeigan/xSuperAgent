# Generate three Mandarin test files locally. No microphone or speakers.
[CmdletBinding()]
param([Parameter(Mandatory)][string] $OutputDirectory)
$ErrorActionPreference = 'Stop'
if (Test-Path -LiteralPath $OutputDirectory) {
    throw 'Specify a new output directory outside the repository.'
}
$voice = New-Object -ComObject SAPI.SpVoice
$mandarin = $voice.GetVoices() | Where-Object { $_.GetDescription() -match 'Huihui' } | Select-Object -First 1
if (-not $mandarin) { throw 'Microsoft Huihui is required only for recorded speech fixtures.' }
$voice.Voice = $mandarin
$voice.Rate = 0
$phrases = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'speech-fixtures.json') -Encoding utf8 -Raw | ConvertFrom-Json
$destination = (New-Item -ItemType Directory -Path $OutputDirectory).FullName
foreach ($key in @('05', '14', '20')) {
    $target = Join-Path $destination ($key + '.wav')
    $stream = New-Object -ComObject SAPI.SpFileStream
    $stream.Format.Type = 18
    $stream.Open($target, 3, $false)
    try {
        $voice.AudioOutputStream = $stream
        [void] $voice.Speak($phrases.$key)
    } finally {
        $stream.Close()
    }
}
Write-Output "Created synthetic WAV fixtures under $destination"
