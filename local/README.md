# AI director untuk semua model, dan orkestrasi agen

Alat AI director Takaloka Studio (footage_index, inspect_source, plan_sequence, rakit lewat edit_clips, editorial_qc, review) dulu hanya bisa dipakai lewat aplikasi ChatGPT, karena server mengenali pengguna dari header khusus OpenAI. Sekarang server yang sama bisa dipakai model apa pun yang mendukung MCP, dan ada papan agen untuk membagi pekerjaan ke beberapa agen yang saling menilai sampai selesai.

## Tiga cara menyambung

| Cara | Untuk | Identitas |
|---|---|---|
| Aplikasi ChatGPT (seperti sebelumnya) | ChatGPT | header `oai-authenticated-user-id` dari hosting OpenAI |
| Server yang di-deploy dengan token | klien MCP yang bisa mengirim header: Claude Code, Gemini CLI, Cursor, Codex | `Authorization: Bearer <token>`, peta token ke pengguna di secret `STUDIO_TOKENS` (JSON, token minimal 16 karakter) |
| Server lokal di komputer sendiri | Claude Desktop/Code, Gemini CLI, Cursor, Codex, model lokal | satu pengguna, `--user` |

Deployment tanpa `STUDIO_TOKENS` dan `STUDIO_LOCAL_USER` berperilaku persis seperti sebelumnya.

Begitu `STUDIO_TOKENS` diisi, header `oai-authenticated-user-id` diabaikan, karena siapa pun bisa mengirimnya. Kalau satu deployment melayani ChatGPT dan klien bertoken sekaligus, dan hanya bisa dicapai lewat hosting aplikasi ChatGPT, setel `TRUST_OAI_HEADER=1`.

## Server lokal

```bash
node local/server.mjs http --port 8787 --user saya        # editor di http://127.0.0.1:8787/, MCP di /mcp
node local/server.mjs stdio --user saya                   # MCP lewat stdin/stdout
```

Data proyek disimpan di `~/.takavideo` (ubah dengan `--data`). Buka editornya di browser agar perintah seperti frame, listen, transkripsi dan ekspor bisa berjalan, sama seperti tab Studio di ChatGPT.

Server http hanya mendengar 127.0.0.1, menolak permintaan dari situs lain (Origin dan Host diperiksa), dan bisa diberi `--token` agar `/mcp` butuh `Authorization: Bearer <token>`. Membukanya ke jaringan (`--host 0.0.0.0`) wajib memakai `--token`, dan token itu berlaku untuk semua halaman: browser akan meminta login, isi kata sandinya dengan token. Sambungannya HTTP biasa, jadi pakai hanya di jaringan yang kamu percaya.

Contoh menyambung (format umum tiap klien, sesuaikan jalurnya):

```jsonc
// Claude Desktop (claude_desktop_config.json), Gemini CLI (~/.gemini/settings.json), Cursor (.cursor/mcp.json)
{"mcpServers":{"takavideo":{"command":"node","args":["/jalur/takavideo/local/server.mjs","stdio","--user","saya"]}}}
```

```bash
claude mcp add takavideo -- node /jalur/takavideo/local/server.mjs stdio --user saya   # Claude Code
```

```toml
# Codex CLI (~/.codex/config.toml)
[mcp_servers.takavideo]
command = "node"
args = ["/jalur/takavideo/local/server.mjs", "stdio", "--user", "saya"]
```

## Artefak Claude

Artefak takavideo tidak punya server, jadi alat director dijalankan di ruang kerja Claude dengan proyek dari database artefak:

1. Claude membaca `studio/proyek` (dan `analisis/*`, `agen/papan` bila ada) dengan alat database artefak, lalu menyimpannya sebagai `DIR/proyek.json`, `DIR/analisis/<key>.json`, `DIR/papan.json`.
2. `node local/artifact.mjs import DIR --user saya`
3. Pakai alat director dan papan agen lewat `local/server.mjs stdio` atau `toolCaller` dari `local/orchestra.mjs`.
4. `node local/artifact.mjs export DIR --user saya` menulis `DIR/proyek-baru.json` (dan `papan-baru.json`). Claude menulisnya kembali ke `studio/proyek` dengan `ifVersion` versi yang dibaca di langkah 1, sehingga suntingan pengguna di antara itu tidak tertimpa.

Gambar cuplikan di artefak disimpan sebagai aset, jadi `inspect_source` di sini membaca angka dan momen saja. Untuk melihat gambar, pakai perintah `frame` ke tab Studio seperti biasa.

## Papan agen (orkestrasi)

Satu papan per proyek, disimpan bersama proyek, dipakai lewat alat MCP biasa sehingga model mana pun bisa memainkan peran mana pun, dan satu run bisa dilanjutkan di chat lain.

```
define (goal, kriteria) → plan (tugas per peran, needs) → claim → kerja → submit → review
                                                         ↑         │ handoff ke peran lain │
                                                         └── revise + catatan (maks maxRounds) ──→ eskalasi ke orkestrator
semua tugas lulus → tugas "final" (QC menilai seluruh tujuan, orkestrator menilai QC) → selesai
```

| Peran | Tugas |
|---|---|
| orchestrator | menetapkan tujuan, merencanakan, menilai QC, menyelesaikan eskalasi |
| analyst | memahami footage: footage_index, inspect_source, frame, listen, hasil jembatan video ke token |
| director | treatment dan urutan cerita: plan_sequence, simulasi dan rakit |
| editor | suntingan presisi: dialog, transisi, warna, keyframe |
| sound | musik, efek suara, mixer |
| graphics | subtitle, teks kinetik, grafik gerak |
| qc | menilai hasil terhadap instruksi dan kriteria, mengembalikan dengan catatan, menambah tugas susulan |

Aturan yang dijaga server:
- `agent_board` selalu menyebut langkah berikutnya (`next`), jadi loop tidak putus.
- Tugas hanya selesai setelah `agent_review` oleh peran lain; penilai tidak boleh menilai pekerjaannya sendiri (diperiksa bila klien mengisi `agent`); lulus tidak bisa dipakai bila ada kriteria yang gagal.
- `agent_handoff` membuat sub-tugas untuk peran lain; tugas asal menunggu dan kembali ke antrean dengan jawabannya.
- `revise` bisa menambah tugas susulan untuk peran lain yang harus selesai dulu.
- Setelah `maxRounds` revisi, tugas dieskalasi ke orkestrator (retry, accept atau cancel).
- Tugas yang ditinggal pekerja kembali ke antrean setelah 30 menit; dua pekerja tidak pernah mendapat tugas yang sama.

### Menjalankan otomatis dengan model pilihan

```bash
export ANTHROPIC_API_KEY=... GEMINI_API_KEY=... OPENAI_API_KEY=...
node local/orchestra.mjs --goal "Reel 60 detik sorotan diskusi film" \
  --criteria "Durasi 55-65 detik;Subtitle terbaca;Tidak ada potongan di tengah kalimat" \
  --model anthropic:MODEL --role analyst=gemini:MODEL --role qc=openai:MODEL --parallel 2
```

Penyedia: `anthropic:`, `openai:`, `gemini:`, dan `compat:` untuk server yang kompatibel OpenAI (Ollama, OpenRouter, LM Studio) lewat `OPENAI_BASE_URL`. Setiap peran hanya melihat alat perannya. Tanpa kunci API, papan yang sama bisa dijalankan langsung dari chat: model di chat memanggil `agent_board` lalu mengikuti `next`.

## Tes

```bash
npm test      # atau: bash check.sh
```
