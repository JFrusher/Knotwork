#!/usr/bin/env bash
# Ubuntu's age (1.2.1) cannot encrypt to the age1pq1… keys that age 1.3 and later make.
set -euo pipefail
dir=$(mktemp -d)
curl -sSfL -o "$dir/age.tar.gz" https://github.com/FiloSottile/age/releases/download/v1.4.0/age-v1.4.0-linux-amd64.tar.gz
echo "63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd  $dir/age.tar.gz" | sha256sum -c --quiet
tar -xzf "$dir/age.tar.gz" -C "$dir"
sudo install "$dir/age/age" "$dir/age/age-keygen" /usr/local/bin/
