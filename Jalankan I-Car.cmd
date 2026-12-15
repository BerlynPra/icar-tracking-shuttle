@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum ditemukan. Pasang Node.js 24 LTS lalu coba kembali.
  pause
  exit /b 1
)
node -e "const v=process.versions.node.split('.').map(Number); process.exit(v[0]>22?0:v[0]===22?v[1]>=13?0:1:1)"
if errorlevel 1 (
  echo Diperlukan Node.js minimal 22.13. Gunakan Node.js 24 LTS.
  pause
  exit /b 1
)
if not exist "node_modules\vite\package.json" (
  echo Memasang dependensi. Koneksi internet diperlukan untuk langkah ini.
  call npm.cmd ci
  if errorlevel 1 (
    echo Instalasi gagal. Periksa koneksi internet dan jalankan kembali.
    pause
    exit /b 1
  )
)
echo Membangun tampilan iCar Track...
call npm.cmd run build
if errorlevel 1 (
  echo Build gagal. Baca pesan di atas.
  pause
  exit /b 1
)
echo Buka http://localhost:4173 di browser. Biarkan jendela ini tetap terbuka.
call npm.cmd start
pause
