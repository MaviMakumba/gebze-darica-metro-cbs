#!/usr/bin/env bash
# webgis/ klasörünü ayrı yayın deposuna tek commit olarak gönderir (ana proje geçmişi ve e-posta paylaşılmaz).
# Kullanım (proje kökünden):  bash scripts/webgis_yayinla.sh "açıklama"
set -euo pipefail
DEPO=https://github.com/MaviMakumba/gebze-darica-metro-webgis.git
NOREPLY="76664196+MaviMakumba@users.noreply.github.com"
AGAC=$(git rev-parse HEAD:webgis)
ONCEKI=$(git ls-remote "$DEPO" refs/heads/main | cut -f1)
EBEVEYN=()
if [ -n "$ONCEKI" ]; then git fetch -q "$DEPO" main; EBEVEYN=(-p "$ONCEKI"); fi
SHA=$(GIT_AUTHOR_NAME=MaviMakumba GIT_AUTHOR_EMAIL="$NOREPLY" GIT_COMMITTER_NAME=MaviMakumba GIT_COMMITTER_EMAIL="$NOREPLY" \
      git commit-tree "$AGAC" "${EBEVEYN[@]}" -m "${1:-WebGIS güncellemesi}")
git push "$DEPO" "$SHA:refs/heads/main"
echo "Gönderildi: $SHA"
