# Druhý oběh · Hosté

[Otevřít katalog pro hosty](https://filip-druhy-obeh-hoste.buffroadrunner3.chatgpt.site) · přístup se sdíleným heslem.

Tento repozitář obsahuje jen veřejný zdrojový kód. Živé nabídky a přihlášení obsluhuje server mimo GitHub Pages.

Druhé zobrazení původního katalogu. Zachovává procházení fotek a hostova oblíbená v jeho prohlížeči. Nemá přístup k účtu ani oblíbeným vlastníka.

- **Čtení:** server kontroluje náhodné sdílené heslo a podepsanou relaci přes HTTPS pro HTML, soubory i API. Aplikace nezařazuje žádné nabídky do zdrojových souborů.
- **Aktualizace:** po úspěšné ranní aktualizaci načíst výhradně původní /api/catalog, serverově zaslat stav přes /api/sync. Nepoužívat /api/favorites. Server povolí jen výslovně vyjmenovaná pole katalogu, data ukládá do samostatného úložiště hostů a platnost nabídek posuzuje podle původního času ověření. Bez veřejné změny původního webu.
- **Nasazení:** vyžaduje HTTPS s Worker backendem, soukromé R2 úložiště s bindingem CATALOG a runtime hodnoty GUEST_PASSWORD_SHA256 a CATALOG_SYNC_KEY (nezávislé dlouhé kryptograficky náhodné heslo a klíč). Neukládat heslo, token ani jejich otisky do GitHubu, klientského kódu ani veřejné konfigurace. Worker bez všech hodnot přístup neumožní. Praktický test nasazené ochrany je nutný před sdílením URL.
- **GitHub:** repo je pro zdrojový kód. GitHub Pages samotné serverovou ochranu neposkytují.
- **Test:** node scripts/test-guests.mjs. Pro sestavení na Sites nejdřív vytvořit vlastní projekt a .openai/hosting.json s jeho projektovým ID a R2 bindingem, teprve poté node scripts/build-catalog.mjs.

- **Hledání na Vinted:** když dochází balíček, Worker stáhne jednu stránku veřejného hledání (seznam SEARCHES ve worker/catalog.mjs). Nalezené kusy jsou neověřené. Po bloku nebo prázdné odpovědi 30 minut pauza. Podmínky Vinted mohou automatické stahování zakazovat.
- **Místní náhled:** node scripts/dev.mjs, http://localhost:8787, heslo lokal.
