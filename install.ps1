$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$home_ = $env:USERPROFILE

function Test-Vencord($p) { Test-Path (Join-Path $p "src\Vencord.ts") }

$candidates = @("Vencord", "Documents\Vencord", "Desktop\Vencord", "Downloads\Vencord", "source\repos\Vencord", "Github\Vencord") | ForEach-Object { Join-Path $home_ $_ }
$vc = $candidates | Where-Object { Test-Vencord $_ } | Select-Object -First 1

if (-not $vc) {
    $vc = Get-ChildItem $home_ -Directory -Recurse -Depth 3 -Filter "Vencord" -ErrorAction SilentlyContinue |
        Where-Object { Test-Vencord $_.FullName } | Select-Object -First 1 -ExpandProperty FullName
}
function Update-Path { $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User") }
function Has($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function Winget-Install($id) {
    if (-not (Has winget)) { throw "winget nao encontrado. Instale $id manualmente e rode de novo." }
    winget install --id $id -e --silent --accept-package-agreements --accept-source-agreements
    Update-Path
}

if (-not $vc) {
    Write-Host "Vencord nao encontrado. Instalando o que falta..."
    if (-not (Has git)) { Winget-Install "Git.Git" }
    if (-not (Has node)) { Winget-Install "OpenJS.NodeJS.LTS" }
    if (-not (Has pnpm)) { npm install -g pnpm; Update-Path }
    $vc = Join-Path $home_ "Vencord"
    git clone https://github.com/Vendicated/Vencord.git $vc
    if ($LASTEXITCODE -ne 0) { throw "Falha ao clonar o Vencord." }
}
if (-not (Has pnpm)) {
    if (-not (Has npm)) { throw "Node.js nao encontrado. Instale o Node.js e rode de novo." }
    npm install -g pnpm; Update-Path
}
Write-Host "Vencord em: $vc"

# Copia o plugin para a pasta de plugins do Vencord.
$dest = Join-Path $vc "src\userplugins\multiVoice"
New-Item -ItemType Directory -Force $dest | Out-Null
Copy-Item (Join-Path $here "multiVoice\index.tsx") $dest -Force
Write-Host "DiscordUtils instalado."

# 2) ajusta o completeDiscordQuest, se existir e se esta versao do Vencord nao tiver Toasts
$quest = Join-Path $vc "src\userplugins\completeDiscordQuest\index.tsx"
$hasToasts = Select-String -Path (Join-Path $vc "src\webpack\common\*.ts") -Pattern "export (const|let|function) Toasts\b" -Quiet
if ((Test-Path $quest) -and -not $hasToasts) {
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    $txt = [IO.File]::ReadAllText($quest)
    if ($txt -match "\bToasts\b") {
        Copy-Item $quest "$quest.bak" -Force
        $txt = $txt -replace '(import \{[^}]*)\bToasts\b([^}]*\} from "@webpack/common")', '$1showToast$2'
        $txt = $txt -replace 'Toasts\.show\(\{\s*message,\s*id: Toasts\.genId\(\),\s*type: Toasts\.Type\.MESSAGE,?\s*\}\);', 'showToast({ text: message });'
        [IO.File]::WriteAllText($quest, $txt, $utf8)
        if ($txt -match "\bToasts\b") { Write-Warning "completeDiscordQuest ainda usa Toasts em algum ponto; revise (backup em index.tsx.bak)." }
        else { Write-Host "completeDiscordQuest ajustado (backup em index.tsx.bak)." }
    }
}

# 3) rebuild
Push-Location $vc
try {
    if (-not (Test-Path "node_modules")) { pnpm install }
    pnpm build
    if ($LASTEXITCODE -ne 0) { throw "O build falhou. Mande o erro acima para o Heyash." }
    Write-Host "Feche o Discord e escolha a instalacao no menu abaixo para injetar o Vencord atualizado."
    pnpm inject
    if ($LASTEXITCODE -ne 0) { throw "A injecao falhou. Feche o Discord e tente novamente." }
} finally { Pop-Location }

Write-Host ""
Write-Host "Pronto. Reinicie o Discord (Ctrl+R) e ative o DiscordUtils em Configuracoes > Vencord > Plugins."
