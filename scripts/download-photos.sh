#!/usr/bin/env bash
# Скачивает категориальные фотографии с Unsplash в /public/products/
# Если URL отдаёт ошибку — берётся placeholder.

set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/public/products"
mkdir -p "$DIR"
cd "$DIR"

# [filename] → unsplash-photo-id
declare -a photos=(
  "motoblok|1592595896616-c37162298647"
  "kultivator|1416879595882-3373a0480b5b"
  "benzopila|1572462527726-79b3b0d34076"
  "motokosa|1530836369250-ef72a3f5cda8"
  "generator|1581094281911-1c9e3c0ba04c"
  "snegouborschik|1542038334-b34107f5e84b"
  "lopata|1416926339861-e75efed8e10c"
  "grabli|1556909114-f6e7ad7d3136"
  "sekator|1417322747086-a5d22b27aaa3"
  "gazonokosilka|1599451804015-93cab4ab8c91"
  "pila|1426927308491-6380b6a9936f"
  "topor|1480714378408-67cf0d13bc1b"
  "drel|1503602642458-232111445657"
  "shurupovert|1530124566582-a618bc2615dc"
  "ushm|1572613006236-4abc92097b41"
  "lobzik|1487754180451-c456f719a1fc"
  "sabelnaya|1581244277943-fe4a9c777189"
  "nasos|1567721913486-6585f069b332"
  "shlang|1444858291040-58f756a3bdd6"
  "raspylitel|1530836369250-ef72a3f5cda8"
  "kapelnyy|1416879595882-3373a0480b5b"
  "udobreniya|1592595896616-c37162298647"
  "biogumus|1416926339861-e75efed8e10c"
  "zhukoed|1556909114-f6e7ad7d3136"
  "kornevin|1416879595882-3373a0480b5b"
  "semena-ovoschi|1587049352846-4a222e784d38"
  "semena-tsvety|1490750967868-a78c9e3f5fcd"
  "gazon|1416879595882-3373a0480b5b"
  "teplitsa|1500382017468-9049fed747ef"
  "parnik|1417322747086-a5d22b27aaa3"
  "agrovolokno|1500382017468-9049fed747ef"
  "svarka|1581094281911-1c9e3c0ba04c"
  "elektrody|1581094281911-1c9e3c0ba04c"
  "krepezh|1416879595882-3373a0480b5b"
  "perchatki|1573165706949-6cdf78c9d1c0"
  "ochki|1573165706949-6cdf78c9d1c0"
  "respirator|1573165706949-6cdf78c9d1c0"
  "spetsodezhda|1573165706949-6cdf78c9d1c0"
  "kanistra|1542038334-b34107f5e84b"
  "bak|1542038334-b34107f5e84b"
  "konteyner|1542038334-b34107f5e84b"
  "default|1592595896616-c37162298647"
)

ok=0
fail=0
for entry in "${photos[@]}"; do
  filename="${entry%%|*}"
  photo_id="${entry##*|}"
  out="${filename}.jpg"
  if [[ -s "$out" ]]; then
    echo "  ✓ $out (already exists)"
    ok=$((ok + 1))
    continue
  fi
  url="https://images.unsplash.com/photo-${photo_id}?auto=format&fit=crop&w=900&q=75"
  if curl -sSL --max-time 30 -o "$out" "$url" && [[ -s "$out" ]]; then
    size=$(stat -f%z "$out" 2>/dev/null || stat -c%s "$out")
    if [[ "$size" -gt 5000 ]]; then
      echo "  ✓ $out (${size} bytes)"
      ok=$((ok + 1))
    else
      echo "  ✗ $out (too small, fallback)"
      curl -sSL "https://placehold.co/900x900/1F3D2B/FAF8F4?text=${filename}" -o "$out"
      fail=$((fail + 1))
    fi
  else
    echo "  ✗ $out (download failed, fallback)"
    curl -sSL "https://placehold.co/900x900/1F3D2B/FAF8F4?text=${filename}" -o "$out"
    fail=$((fail + 1))
  fi
done

echo ""
echo "Готово: $ok успешно, $fail на placeholder"
ls -la "$DIR" | head -20
