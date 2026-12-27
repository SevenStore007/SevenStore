#!/bin/sh
# Copia o banco e as imagens para BACKUP_DIR e apaga cópias com mais de 14 dias.
# No Docker Compose roda todo dia. Fora dele: npm run backup, agendado no cron do servidor.
set -eu
if [ -f .env ]; then set -a; . ./.env; set +a; fi
pasta="${BACKUP_DIR:-./backups}"
nome="$(date +%Y-%m-%d_%H%M%S)"
umask 077
mkdir -p "$pasta"

# A senha vai por variável de ambiente, para não aparecer na lista de processos.
banco="${DB_NAME:-seven_store}"
copiar() {
  MYSQL_PWD="$DB_PASSWORD" mysqldump --host="${DB_HOST:-127.0.0.1}" --port="${DB_PORT:-3306}" --user="${DB_USER:-seven}" \
    --single-transaction --no-tablespaces --default-character-set=utf8mb4 "$@"
}
# As sessões abertas ficam fora da cópia; só a estrutura da tabela é guardada.
{ copiar --ignore-table="$banco.sessoes" "$banco" && copiar --no-data "$banco" sessoes; } > "$pasta/$nome.sql.parcial"
gzip -c "$pasta/$nome.sql.parcial" > "$pasta/$nome.sql.gz"
rm "$pasta/$nome.sql.parcial"

imagens="${STORAGE_DIR:-./storage}/midia"
if [ -d "$imagens" ]; then tar -czf "$pasta/$nome.imagens.tar.gz" -C "$(dirname "$imagens")" midia; fi

find "$pasta" -maxdepth 1 -type f \( -name '*.sql.gz' -o -name '*.imagens.tar.gz' -o -name '*.parcial' \) -mtime +14 -delete
echo "Backup salvo: $pasta/$nome.sql.gz"
