"""
Extrae campos estructurados del título y descripción en texto libre.
Maneja texto en español e inglés.
"""
import re

# ── Modelos ────────────────────────────────────────────────────────────────────
_MODEL_PATTERNS = [
    # Orden: más específico primero
    (r"iphone\s*17\s*pro\s*max", "iPhone 17 Pro Max"),
    (r"iphone\s*17\s*pro\b",     "iPhone 17 Pro"),
    (r"iphone\s*17\s*air",       "iPhone 17 Air"),
    (r"iphone\s*17\b",           "iPhone 17"),
    (r"iphone\s*16\s*pro\s*max", "iPhone 16 Pro Max"),
    (r"iphone\s*16\s*pro\b",     "iPhone 16 Pro"),
    (r"iphone\s*16\s*plus",      "iPhone 16 Plus"),
    (r"iphone\s*16\b",           "iPhone 16"),
    (r"iphone\s*15\s*pro\s*max", "iPhone 15 Pro Max"),
    (r"iphone\s*15\s*pro\b",     "iPhone 15 Pro"),
    (r"iphone\s*15\s*plus",      "iPhone 15 Plus"),
    (r"iphone\s*15\b",           "iPhone 15"),
    (r"iphone\s*14\s*pro\s*max", "iPhone 14 Pro Max"),
    (r"iphone\s*14\s*pro\b",     "iPhone 14 Pro"),
    (r"iphone\s*14\s*plus",      "iPhone 14 Plus"),
    (r"iphone\s*14\b",           "iPhone 14"),
    (r"iphone\s*13\s*pro\s*max", "iPhone 13 Pro Max"),
    (r"iphone\s*13\s*pro\b",     "iPhone 13 Pro"),
    (r"iphone\s*13\s*mini",      "iPhone 13 Mini"),
    (r"iphone\s*13\b",           "iPhone 13"),
    (r"iphone\s*12\s*pro\s*max", "iPhone 12 Pro Max"),
    (r"iphone\s*12\s*pro\b",     "iPhone 12 Pro"),
    (r"iphone\s*12\s*mini",      "iPhone 12 Mini"),
    (r"iphone\s*12\b",           "iPhone 12"),
    (r"iphone\s*11\s*pro\s*max", "iPhone 11 Pro Max"),
    (r"iphone\s*11\s*pro\b",     "iPhone 11 Pro"),
    (r"iphone\s*11\b",           "iPhone 11"),
    (r"iphone\s*xs\s*max",       "iPhone XS Max"),
    (r"iphone\s*xs\b",           "iPhone XS"),
    (r"iphone\s*xr\b",           "iPhone XR"),
    (r"iphone\s*x\b",            "iPhone X"),
]

# ── Almacenamiento ─────────────────────────────────────────────────────────────
_STORAGE_PATTERNS = [
    # con unidad explícita
    (r"1\s*(?:tb|tera)",          1024),
    (r"512\s*(?:gb|gigas?|g\b)",  512),
    (r"256\s*(?:gb|gigas?|g\b)",  256),
    (r"128\s*(?:gb|gigas?|g\b)",  128),
    (r"64\s*(?:gb|gigas?|g\b)",   64),
    # fallback: capacidad suelta, no seguida de % ni "bs"
    (r"\b512\b(?!\s*%)(?!\s*bs)", 512),
    (r"\b256\b(?!\s*%)(?!\s*bs)", 256),
    (r"\b128\b(?!\s*%)(?!\s*bs)", 128),
    (r"\b64\b(?!\s*%)(?!\s*bs)",  64),
]

# Capacidades de almacenamiento (GB). Un precio igual a uno de estos suele ser
# el storage colocado por error en el campo precio.
_STORAGE_VALUES = {64, 128, 256, 512, 1024}

# Equipos bloqueados / bypass / sin Face ID (NO sirven para comparar precios).
# OJO: no incluimos "icloud" solo, porque muchos anuncios legítimos lo mencionan.
_BLOCKED_PATTERNS = [
    r"\bby\s*-?\s*pass\b", r"\bclizado\b", r"\biclizado\b",
    # \b evita falsos positivos: "desbloqueado" (libre) y "unlocked" NO deben matchear
    r"\bbloquead[oa]\b", r"\bbloqueo\b",
    r"icloud\s*(?:bloque|locked)", r"\blocked\b",
    # "solo wifi" = no activa señal celular → casi siempre es bypass
    r"s[oó]lo\s*(?:a\s+)?wi[\s.\-]?fi", r"s[oó]lo\s+funciona\s+con\s+wi[\s.\-]?fi",
    r"funciona\s+s[oó]lo\s+con\s+wi[\s.\-]?fi", r"[uú]nicamente\s+(?:a\s+|con\s+)?wi[\s.\-]?fi",
    r"\ba\s+wi[\s.\-]?fi\b",
]

# Precio mínimo realista por modelo (BOB)
_MODEL_MIN_PRICE = {
    "iPhone X": 400, "iPhone XS": 500, "iPhone XS Max": 600, "iPhone XR": 500,
    "iPhone 11": 600, "iPhone 11 Pro": 900, "iPhone 11 Pro Max": 1100,
    "iPhone 12 Mini": 900, "iPhone 12": 1000, "iPhone 12 Pro": 1500, "iPhone 12 Pro Max": 1800,
    "iPhone 13 Mini": 1500, "iPhone 13": 1800, "iPhone 13 Pro": 2500, "iPhone 13 Pro Max": 2800,
    "iPhone 14": 2200, "iPhone 14 Plus": 2500, "iPhone 14 Pro": 3000, "iPhone 14 Pro Max": 3500,
    "iPhone 15": 3000, "iPhone 15 Plus": 3300, "iPhone 15 Pro": 4000, "iPhone 15 Pro Max": 4800,
    "iPhone 16": 4000, "iPhone 16 Plus": 4500, "iPhone 16 Pro": 5000, "iPhone 16 Pro Max": 5500,
    "iPhone 17": 6000, "iPhone 17 Air": 6500, "iPhone 17 Pro": 7000, "iPhone 17 Pro Max": 8000,
}

# Defectos que siempre cuentan (no dependen de negación)
_DEFECT_ALWAYS = [
    r"roto", r"quebrado", r"rajado", r"cracked", r"broken",
    r"pantalla rota", r"vidrio roto", r"golpe", r"abollo",
    r"no prende", r"no enciende", r"no funciona", r"para piezas",
    r"face id da[ñn]ad", r"touch da[ñn]ad", r"sin\s*face\s*id", r"sin\s*faceid",
    r"liciad[oa]",
]

# Defectos que pueden venir negados ("ninguna pieza cambiada", "nada cambiado")
_DEFECT_NEGATABLE = [
    r"pantalla\s+cambiada", r"bater[íi]a\s+cambiada", r"pila\s+cambiada",
    r"display\s+cambiad", r"m[óo]dulo\s+cambiad", r"pieza[s]?\s+cambiad",
    r"cambiad[oa]\s+por\s+otra",
]

_NEGATIONS = ["nada", "ninguna", "ningun", "ningún", "sin", "no", "nunca", "cero", "jamas", "jamás"]

# ── Colores ────────────────────────────────────────────────────────────────────
_COLOR_MAP = {
    # Nombres de Apple (en)
    r"natural titanium":  "Natural Titanium",
    r"white titanium":    "White Titanium",
    r"black titanium":    "Black Titanium",
    r"blue titanium":     "Blue Titanium",
    r"desert titanium":   "Desert Titanium",
    r"teal":              "Teal",
    r"ultramarine":       "Ultramarine",
    r"pink":              "Pink",
    r"sierra blue":       "Sierra Blue",
    r"pacific blue":      "Pacific Blue",
    r"alpine green":      "Alpine Green",
    r"midnight":          "Midnight",
    r"starlight":         "Starlight",
    r"product red|red":   "Product Red",
    r"deep purple":       "Deep Purple",
    r"space black":       "Space Black",
    r"space gr[ae]y":     "Space Gray",
    r"gold":              "Gold",
    r"silver":            "Silver",
    r"green":             "Green",
    r"purple":            "Purple",
    r"blue":              "Blue",
    # Español
    r"titanio natural":   "Natural Titanium",
    r"titanio blanco":    "White Titanium",
    r"titanio negro":     "Black Titanium",
    r"titanio azul":      "Blue Titanium",
    r"medianoche":        "Midnight",
    r"luz estelar":       "Starlight",
    r"negro":             "Black",
    r"blanco":            "White",
    r"dorado":            "Gold",
    r"plateado":          "Silver",
    r"azul":              "Blue",
    r"verde":             "Green",
    r"morado|violeta":    "Purple",
    r"rojo":              "Product Red",
    r"rosa":              "Pink",
    r"gris espacial":     "Space Gray",
}

# ── Condición ─────────────────────────────────────────────────────────────────
_CONDITION_PATTERNS = [
    ("new",       [r"nuevo\b", r"en caja", r"sin abrir", r"sellado", r"brand new", r"sealed"]),
    ("like_new",  [r"como nuevo", r"excelente estado", r"estado excelente", r"perfecto estado",
                   r"impecable", r"10/10", r"like new"]),
    ("good",      [r"buen estado", r"estado bueno", r"bien cuidado", r"good condition",
                   r"8/10", r"9/10", r"usado"]),
    ("fair",      [r"detalle", r"rayón", r"pequeño golpe", r"marca", r"scratche",
                   r"fair condition", r"7/10", r"6/10"]),
    ("damaged",   [r"pantalla rota", r"roto", r"quebrado", r"rajado", r"cracked",
                   r"broken", r"para piezas", r"for parts"]),
]

# ── Libre de registro / Desbloqueado ──────────────────────────────────────────
_UNLOCKED_KEYWORDS = [
    r"libre de registro", r"liberado", r"desbloqueado", r"sin chip",
    r"libre operadora", r"libre de carrier", r"unlocked", r"factory unlocked",
    r"internacional", r"inter\b",
]
_LOCKED_CARRIERS = [
    r"entel", r"movistar", r"claro", r"wom", r"personal", r"telcel",
    r"tigo", r"at&t", r"t-mobile", r"verizon", r"sprint", r"rogers",
    r"bloqueado", r"locked",
]

# ── Daño / Problemas ─────────────────────────────────────────────────────────
_DAMAGE_KEYWORDS = [
    r"roto", r"quebrado", r"rajado", r"cracked", r"broken",
    r"pantalla rota", r"vidrio roto", r"golpe", r"abollo",
    r"no prende", r"no enciende", r"no funciona", r"para piezas",
    r"face id dañado", r"touch dañado",
]


def _normalize(text: str) -> str:
    return text.lower().strip()


def detect_model(text: str) -> str | None:
    t = _normalize(text)
    for pattern, model in _MODEL_PATTERNS:
        if re.search(pattern, t):
            return model
    return None


def detect_storage(text: str) -> int | None:
    t = _normalize(text)
    for pattern, gb in _STORAGE_PATTERNS:
        if re.search(pattern, t):
            return gb
    return None


def detect_color(text: str) -> str | None:
    t = _normalize(text)
    for pattern, color in _COLOR_MAP.items():
        if re.search(pattern, t):
            return color
    return None


def detect_battery(text: str) -> int | None:
    """Extrae el porcentaje de batería del texto. Devuelve int o None."""
    t = _normalize(text)
    # Patrones: "batería 89%", "89% batería", "bat: 89", "batt 89%"
    patterns = [
        r"bater[íi]a\b[^0-9]{0,10}(\d{2,3})\s*%",   # "Batería 🔋 75%", "batería: 89%"
        r"bat(?:tery)?\s*(?:health|salud)?\s*[:\-]?\s*(\d{2,3})\s*%",
        r"(\d{2,3})\s*%\s*(?:de\s+)?bater[íi]a",
        r"(\d{2,3})\s*%\s*bat(?:tery)?",
        r"capacidad\s+de\s+bater[íi]a\b[^0-9]{0,10}(\d{2,3})\s*%",
        # "batería" con palabras de por medio: "batería cambiada ... al 89%"
        r"bater[íi]a[^%]{0,40}?(\d{2,3})\s*%",
        # sin signo %: "bateria 88", "salud de bateria 90", "bat 87"
        r"bater[íi]a\b[^0-9]{0,10}(\d{2,3})\b",
        r"bat(?:tery)?\s*(?:health|salud)?\s*[:\-]?\s*(\d{2,3})\b",
    ]
    for p in patterns:
        m = re.search(p, t)
        if m:
            val = int(m.group(1))
            if 50 <= val <= 100:   # filtra falsos positivos (e.g. 256%)
                return val
    return None


def detect_condition(text: str) -> str | None:
    t = _normalize(text)
    for condition, patterns in _CONDITION_PATTERNS:
        for p in patterns:
            if re.search(p, t):
                return condition
    return None


def detect_unlocked(text: str) -> bool | None:
    t = _normalize(text)
    for p in _UNLOCKED_KEYWORDS:
        if re.search(p, t):
            return True
    for p in _LOCKED_CARRIERS:
        if re.search(p, t):
            return False
    return None


def detect_damage(text: str) -> bool:
    """Defecto/daño con manejo de negaciones ('ninguna pieza cambiada' = limpio)."""
    t = _normalize(text)
    if any(re.search(p, t) for p in _DEFECT_ALWAYS):
        return True
    for p in _DEFECT_NEGATABLE:
        for m in re.finditer(p, t):
            before = t[max(0, m.start() - 22):m.start()]
            negated = any(re.search(rf"\b{n}\b[^.]{{0,14}}$", before) for n in _NEGATIONS)
            if not negated:
                return True
    return False


def detect_blocked(text: str) -> bool:
    """Bloqueado/bypass con negaciones ('nada de bypass' / 'sin bypass' = NO)."""
    t = _normalize(text)
    for p in _BLOCKED_PATTERNS:
        for m in re.finditer(p, t):
            before = t[max(0, m.start() - 22):m.start()]
            negated = any(re.search(rf"\b{n}\b[^.]{{0,14}}$", before) for n in _NEGATIONS)
            if not negated:
                return True
    return False


def classify_price(price: float | None, currency: str = "BOB", model: str | None = None, usd_rate: float = 6.96) -> str:
    """Clasifica el precio: ok / unknown / suspicious. Usa piso por modelo."""
    if price is None or price == 0:
        return "unknown"

    # Normalizar a BOB para comparar rangos
    amount_bob = price if currency == "BOB" else price * usd_rate

    # Piso realista por modelo (o 500 Bs genérico). Debajo = revisar.
    floor = _MODEL_MIN_PRICE.get(model or "", 500)
    if amount_bob < floor:
        return "suspicious"

    # Demasiado caro para cualquier iPhone
    if amount_bob > 65_000:
        return "suspicious"

    # Precio igual a una capacidad de almacenamiento (storage puesto como precio)
    if currency == "BOB" and int(price) in _STORAGE_VALUES:
        return "suspicious"

    # Números "trampa" comunes: 999, 9999, 99999, 999999, 9999999
    s = str(int(price))
    if len(s) >= 4 and len(set(s)) == 1:          # 1111, 9999, 88888
        return "suspicious"
    if re.match(r"^9+$", s) and len(s) >= 4:       # 9999, 99999, 999999
        return "suspicious"
    if re.match(r"^1(0+)$", s) and len(s) >= 7:    # 1000000, 10000000
        return "suspicious"
    if price in (123456, 1234567, 12345678, 111111, 222222, 333333):
        return "suspicious"

    return "ok"


def calculate_confidence(listing: dict) -> float:
    """0.0 - 1.0: qué tan completos quedaron los campos parseados."""
    weights = {
        "model":              0.30,
        "price":              0.15,
        "storage_gb":         0.15,
        "battery_health_pct": 0.15,
        "color":              0.10,
        "condition":          0.15,
    }
    score = 0.0
    for field, weight in weights.items():
        val = listing.get(field)
        if val is not None:
            # El precio solo suma si es "ok"
            if field == "price" and listing.get("price_status") != "ok":
                continue
            score += weight
    return round(score, 2)


def enrich(listing: dict) -> dict:
    """
    Recibe un listing con al menos 'title' y 'description'.
    Agrega campos estructurados derivados del texto y clasifica el precio.
    """
    combined = f"{listing.get('title', '')} {listing.get('description', '')}"

    # Usar `or` en vez de setdefault — setdefault no sobreescribe None existentes
    listing["model"]              = listing.get("model")              or detect_model(combined)
    listing["storage_gb"]         = listing.get("storage_gb")         or detect_storage(combined)
    listing["color"]              = listing.get("color")              or detect_color(combined)
    listing["battery_health_pct"] = listing.get("battery_health_pct") or detect_battery(combined)
    listing["condition"]          = listing.get("condition")          or detect_condition(combined)
    # is_unlocked: False es valor válido, no sobreescribir con None
    if listing.get("is_unlocked") is None:
        listing["is_unlocked"] = detect_unlocked(combined)
    listing["has_damage"] = detect_damage(combined)
    listing["is_blocked"] = detect_blocked(combined)

    # Un equipo defectuoso no puede figurar como nuevo/como nuevo/bueno
    if listing["has_damage"] and listing.get("condition") in (None, "new", "like_new", "good"):
        listing["condition"] = "fair"

    # Clasificar calidad del precio (con piso por modelo)
    listing["price_status"] = classify_price(
        listing.get("price"),
        listing.get("currency", "BOB"),
        listing.get("model"),
    )

    # Si el precio es sospechoso, no lo usamos en cálculos pero lo guardamos
    # para que el usuario lo pueda revisar manualmente desde el dashboard
    if listing["price_status"] == "suspicious":
        listing["price_original"] = listing.get("price")
        listing["price"] = None
    elif listing["price_status"] == "unknown":
        listing["price"] = None

    listing["parse_confidence"] = calculate_confidence(listing)
    listing["needs_review"] = listing["price_status"] != "ok" or listing["is_blocked"]

    return listing
