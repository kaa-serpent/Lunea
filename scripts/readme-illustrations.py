#!/usr/bin/env python3
"""Génère les illustrations SVG du README de Lunea, avec des données fictives uniquement.

Usage : python3 scripts/readme-illustrations.py

Écrit les fichiers dans docs/readme/. La bannière (hero.svg) intègre les captures de
docs/screenshots/, converties en JPEG avec `sips` sur macOS pour alléger le fichier.
Sans `sips`, les PNG sont intégrés tels quels et la bannière est plus lourde.
Les autres illustrations sont des maquettes vectorielles aux couleurs de src/ui.tsx.
Après modification, vérifier le rendu dans un navigateur avant de commiter.
"""
import base64, math, shutil, subprocess, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'docs' / 'readme'
SHOTS = ROOT / 'docs' / 'screenshots'
OUT.mkdir(parents=True, exist_ok=True)


def screenshot_uri(name):
    """Renvoie la capture docs/screenshots/<name>.png sous forme d’URI data."""
    png = SHOTS / f'{name}.png'
    if shutil.which('sips'):
        with tempfile.TemporaryDirectory() as tmp:
            jpg = Path(tmp) / f'{name}.jpg'
            subprocess.run(['sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '72', '-Z', '1100',
                            str(png), '--out', str(jpg)], check=True, capture_output=True)
            return 'data:image/jpeg;base64,' + base64.b64encode(jpg.read_bytes()).decode()
    return 'data:image/png;base64,' + base64.b64encode(png.read_bytes()).decode()


FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
LIGHT = dict(bg='#FFFAFB', paper='#FFFFFF', ink='#302337', muted='#746776', accent='#B81246',
             soft='#FFE1EA', line='#EFE3E9', green='#116A64', greenSoft='#DDF6F1', on='#FFFFFF')
PLUM = dict(LIGHT, bg='#FBF8FF', accent='#694097', soft='#EEE3FB', line='#E4D9EE')
DARK = dict(bg='#1C1521', paper='#2C2133', ink='#FFF3FA', muted='#CDBDCE', accent='#FF99B5',
            soft='#52263D', line='#604E61', green='#79DFCC', greenSoft='#164640', on='#341123')
PHASE = ['#DB2459', '#FFBB7C', '#54CEBC', '#B196EB']
PHASE_SOFT = ['#FBE0E8', '#FFF0E3', '#E2F6F2', '#F1EBFC']
PHASE_INK = ['#B81246', '#91430C', '#116A64', '#694097']
C = LIGHT
_uid = [0]


def uid(p='i'):
    _uid[0] += 1
    return f'{p}{_uid[0]}'


def esc(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def t(x, y, s, size=13, fill=None, w=400, anchor='start', extra=''):
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" font-weight="{w}" fill="{fill or C["ink"]}" '
            f'text-anchor="{anchor}" {extra}>{esc(s)}</text>')


def r(x, y, w, h, rx=0, fill='none', stroke=None, sw=1, extra=''):
    s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ''
    return f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" fill="{fill}"{s} {extra}/>'


def tw(s, size):
    return len(s) * size * 0.56


def chip(x, y, label, sel=False, size=11, h=24, color=None, pad=10, w=None):
    color = color or C['accent']
    w = w or tw(label, size) + 2 * pad
    fill = color if sel else C['paper']
    stroke = color if sel else C['line']
    ink = C['on'] if sel else C['ink']
    return (r(x, y, w, h, h / 2, fill, stroke, 1) +
            t(x + w / 2, y + h / 2 + size * 0.36, label, size, ink, 700 if sel else 400, 'middle')), w


def chips(x, y, labels, selected=(), size=11, gap=6, **kw):
    out, cx = [], x
    for i, l in enumerate(labels):
        s, w = chip(cx, y, l, i in selected, size, **kw)
        out.append(s)
        cx += w + gap
    return ''.join(out)


def sparkle(cx, cy, s, fill, op=1.0):
    k = s * 0.22
    d = (f'M{cx},{cy - s} Q{cx + k},{cy - k} {cx + s},{cy} Q{cx + k},{cy + k} {cx},{cy + s} '
         f'Q{cx - k},{cy + k} {cx - s},{cy} Q{cx - k},{cy - k} {cx},{cy - s}Z')
    return f'<path d="{d}" fill="{fill}" opacity="{op}"/>'


def logo(x, y, s=24):
    k = s / 24
    return (f'<g transform="translate({x},{y}) scale({k})">' + r(0, 0, 24, 24, 7, '#9E2350') +
            '<circle cx="10.5" cy="12.5" r="7.5" fill="#FFF1E3"/><circle cx="14" cy="10" r="6.3" fill="#9E2350"/>'
            '<circle cx="15.5" cy="11.5" r="2.6" fill="#F08AA5"/>' + sparkle(19.5, 5, 2, '#FFF1E3') + '</g>')


def header(sw, title):
    return (t(16, 18, '14:02', 10, C['ink'], 600) +
            f'<g fill="{C["ink"]}"><circle cx="{sw - 34}" cy="14" r="2.4"/><circle cx="{sw - 26}" cy="14" r="2.4"/>'
            f'<rect x="{sw - 20}" y="10" width="10" height="8" rx="2"/></g>' +
            logo(16, 32, 24) + t(46, 51, 'lunea', 21, C['accent'], 700, extra='letter-spacing="-0.8"') +
            t(sw - 16, 50, title, 13, C['ink'], 700, 'end'))


def phone(x, y, w, h, inner, theme=None, rot=0, shadow=True, bezel=9):
    th = theme or C
    cid = uid('scr')
    sw, sh = w - 2 * bezel, h - 2 * bezel
    tr = f'translate({x},{y})' + (f' rotate({rot} {w / 2} {h / 2})' if rot else '')
    filt = ' filter="url(#shadow)"' if shadow else ''
    return (f'<g transform="{tr}">'
            f'<clipPath id="{cid}"><rect x="{bezel}" y="{bezel}" width="{sw}" height="{sh}" rx="30"/></clipPath>'
            f'{r(0, 0, w, h, 38, "#241A2B", extra=filt)}'
            f'{r(1.5, 1.5, w - 3, h - 3, 37, "none", "#4A3A52", 1.5)}'
            f'<g clip-path="url(#{cid})">{r(bezel, bezel, sw, sh, 0, th["bg"])}'
            f'<g transform="translate({bezel},{bezel})">{inner(sw, sh) if callable(inner) else inner}</g></g>'
            f'{r(w / 2 - 34, bezel + 6, 68, 18, 9, "#241A2B")}'
            '</g>')


def defs(extra=''):
    return ('<defs><filter id="shadow" x="-30%" y="-20%" width="160%" height="150%">'
            '<feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#3B1530" flood-opacity="0.28"/></filter>'
            '<filter id="soft" x="-20%" y="-20%" width="140%" height="160%">'
            '<feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#3B1530" flood-opacity="0.14"/></filter>'
            f'{extra}</defs>')


def canvas(W, H, body, c1='#FFF0F5', c2='#F4EEFF', label='', deco=True):
    gid, cid = uid('bg'), uid('card')
    sparkles = ''
    if deco:
        sparkles = (sparkle(W - 46, 46, 11, '#E6A3BA', .7) + sparkle(W - 78, 80, 6, '#C7B2EC', .8) +
                    sparkle(36, H - 40, 8, '#E6A3BA', .6) + f'<circle cx="{W - 120}" cy="34" r="3" fill="#C7B2EC" opacity=".7"/>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" '
            f'role="img" aria-label="{esc(label)}" font-family="{FONT}">'
            f'<title>{esc(label)}</title>' + defs(
                f'<linearGradient id="{gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{c1}"/>'
                f'<stop offset="1" stop-color="{c2}"/></linearGradient>'
                f'<clipPath id="{cid}"><rect width="{W}" height="{H}" rx="28"/></clipPath>') +
            f'<g clip-path="url(#{cid})"><rect width="{W}" height="{H}" fill="url(#{gid})"/>{sparkles}{body}</g></svg>')


def card(x, y, w, h, inner='', fill=None, rx=18, shadow=True):
    return (r(x, y, w, h, rx, fill or C['paper'], C['line'], 1, ' filter="url(#soft)"' if shadow else '') + inner)


def icon_circle(cx, cy, rad, fill, glyph):
    return f'<circle cx="{cx}" cy="{cy}" r="{rad}" fill="{fill}"/>' + glyph


def lock_glyph(cx, cy, col, s=1.0):
    return (f'<g transform="translate({cx},{cy}) scale({s})" fill="none" stroke="{col}" stroke-width="2" stroke-linecap="round">'
            '<rect x="-6" y="-1" width="12" height="9" rx="2" fill="' + col + '"/><path d="M-3.5,-1 v-3 a3.5,3.5 0 0 1 7,0 v3"/></g>')


def check_glyph(cx, cy, col, s=1.0):
    return (f'<path transform="translate({cx},{cy}) scale({s})" d="M-4.5,0 l3,3 l6,-6.5" fill="none" stroke="{col}" '
            'stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>')


def arc(cx, cy, rad, a0, a1):
    p0 = (cx + rad * math.cos(math.radians(a0)), cy + rad * math.sin(math.radians(a0)))
    p1 = (cx + rad * math.cos(math.radians(a1)), cy + rad * math.sin(math.radians(a1)))
    large = 1 if a1 - a0 > 180 else 0
    return f'M{p0[0]:.2f},{p0[1]:.2f} A{rad},{rad} 0 {large} 1 {p1[0]:.2f},{p1[1]:.2f}'


def ring(cx, cy, rad, thick, theme, labels=True, center=True, scale=1.0):
    days = [4, 10, 1, 13]
    total, a, out = sum(days), -90.0, []
    for i, d in enumerate(days):
        span = 360 * d / total
        gap = 1.2
        out.append(f'<path d="{arc(cx, cy, rad, a + gap / 2, a + span - gap / 2)}" fill="none" stroke="{PHASE[i]}" '
                   f'stroke-width="{thick}"/>')
        if labels and d > 1:
            m = math.radians(a + span / 2)
            out.append(t(cx + rad * math.cos(m), cy + rad * math.sin(m) + 4 * scale, f'{d} j', 11 * scale,
                         '#FFFFFF' if i == 0 else '#302337', 700, 'middle'))
        a += span
    # Repère du jour 17
    m = math.radians(-90 + 360 * 16.5 / total)
    out.append(f'<circle cx="{cx + rad * math.cos(m):.1f}" cy="{cy + rad * math.sin(m):.1f}" r="{thick / 2 - 3}" '
               f'fill="{theme["accent"]}" stroke="{theme["bg"]}" stroke-width="3"/>')
    if center:
        out.append(t(cx, cy - 16 * scale, 'Règles estimées', 11 * scale, theme['muted'], 400, 'middle'))
        out.append(t(cx, cy + 10 * scale, '26 déc.', 26 * scale, theme['accent'], 700, 'middle'))
        out.append(t(cx, cy + 30 * scale, 'Jour 17 du cycle', 11 * scale, theme['muted'], 400, 'middle'))
    return ''.join(out)


def write(name, svg):
    (OUT / name).write_text(svg, encoding='utf-8')
    print(name, len(svg) // 1024, 'Kio')


# ---------------------------------------------------------------- hero
def hero():
    global C
    C = LIGHT
    W, H = 1280, 660

    def shot(name):
        uri = screenshot_uri(name)

        def inner(sw, sh):
            return (f'<image href="{uri}" x="0" y="0" width="{sw}" '
                    f'height="{sw * 2400 / 1080:.1f}" preserveAspectRatio="xMidYMin slice"/>')
        return inner

    body = (
        '<circle cx="640" cy="760" r="520" fill="#FFFFFF" opacity=".06"/>'
        '<circle cx="640" cy="760" r="380" fill="#FFFFFF" opacity=".05"/>'
        # croissant décoratif
        '<g opacity=".16"><circle cx="150" cy="150" r="92" fill="#FFF1E3"/><circle cx="196" cy="118" r="84" fill="#8E2258"/></g>'
        + sparkle(1150, 110, 16, '#FFF1E3', .9) + sparkle(1205, 170, 8, '#FFF1E3', .7) + sparkle(90, 520, 10, '#FFF1E3', .6)
        + sparkle(300, 70, 7, '#FFF1E3', .7) + sparkle(990, 600, 9, '#FFF1E3', .5)
        + '<circle cx="1080" cy="70" r="3" fill="#FFF1E3" opacity=".7"/><circle cx="230" cy="600" r="3" fill="#FFF1E3" opacity=".6"/>'
        + phone(250, 120, 270, 580, shot('calendrier'), rot=-7)
        + phone(760, 120, 270, 580, shot('analyses'), rot=7)
        + phone(482, 40, 316, 680, shot('cycle'))
    )

    def pill(x, y, label, glyph):
        w = tw(label, 15) + 62
        return (f'<g filter="url(#soft)">{r(x, y, w, 44, 22, "#FFFFFF")}</g>' +
                icon_circle(x + 22, y + 22, 14, '#FFE1EA', glyph) + t(x + 44, y + 27.5, label, 15, '#302337', 600))

    body += (pill(46, 210, 'Chiffré sur l’appareil', lock_glyph(68, 230, '#B81246', .9))
             + pill(84, 290, 'Sans compte', check_glyph(106, 312, '#B81246'))
             + pill(46, 370, '100 % hors ligne', check_glyph(68, 392, '#B81246'))
             + pill(1032, 250, 'Gratuit', check_glyph(1054, 272, '#B81246'))
             + pill(1004, 330, 'En français', check_glyph(1026, 352, '#B81246'))
             + pill(1018, 410, 'Sans pub', check_glyph(1040, 432, '#B81246')))
    write('hero.svg', canvas(W, H, body, '#A3204F', '#5A2A82', deco=False,
                             label='Trois écrans de Lunea : calendrier, cercle du cycle et analyses'))


# ---------------------------------------------------------------- journal
def journal():
    global C
    C = LIGHT

    def a(sw, sh):
        y = 66
        s = header(sw, 'Journal')
        s += f'<path d="M24,{y + 20} l-5,-5 l5,-5" fill="none" stroke="{C["accent"]}" stroke-width="2.2" stroke-linecap="round"/>'
        s += t(sw / 2, y + 20, 'lundi 14 décembre', 13, C['ink'], 700, 'middle')
        s += f'<path d="M{sw - 24},{y + 10} l5,5 l-5,5" fill="none" stroke="{C["accent"]}" stroke-width="2.2" stroke-linecap="round"/>'
        y += 50
        s += t(16, y, 'Votre ressenti', 16, C['ink'], 700)
        rows = [('Flux', ['Absent', 'Léger', 'Moyen', 'Abondant'], 1),
                ('Douleur', ['Absent', 'Léger', 'Modéré', 'Fort'], 2),
                ('Fatigue', ['Absent', 'Léger', 'Modéré', 'Fort'], 1),
                ('Ballonnements', ['Absent', 'Léger', 'Modéré', 'Fort'], 0)]
        y += 14
        for label, opts, sel in rows:
            s += t(16, y + 12, label, 11.5, C['muted'], 600)
            s += chips(16, y + 20, opts, (sel,), 10.5, 5, h=24, pad=8)
            y += 56
        s += t(16, y + 12, 'Note', 11.5, C['muted'], 600)
        s += r(16, y + 20, sw - 32, 52, 12, C['paper'], C['line'])
        s += t(28, y + 41, 'Balade au parc à midi,', 11.5, C['ink'])
        s += t(28, y + 58, 'ça m’a fait du bien.', 11.5, C['ink'])
        y += 88
        s += r(16, y, sw - 32, 42, 21, C['accent']) + t(sw / 2, y + 26, 'Enregistrer la journée', 13, '#FFFFFF', 700, 'middle')
        return s

    def b(sw, sh):
        s = header(sw, 'Santé')
        y = 82
        s += t(16, y, 'Santé et habitudes', 16, C['ink'], 700)
        s += chips(16, y + 12, ['Quotidien', 'Douleurs et traitements'], (1,), 10.5, 5, h=24, pad=8)
        s += chips(16, y + 42, ['Endométriose', 'SOPK', 'Fertilité'], (), 10.5, 5, h=24, pad=8)
        y += 84
        # segment face / dos
        s += r(sw / 2 - 70, y, 140, 28, 14, C['soft'])
        s += r(sw / 2 - 68, y + 2, 68, 24, 12, C['accent']) + t(sw / 2 - 34, y + 18, 'Face', 11, '#FFFFFF', 700, 'middle')
        s += t(sw / 2 + 34, y + 18, 'Dos', 11, C['accent'], 600, 'middle')
        cx, top = sw / 2, y + 46
        body = '#F6E9EF'
        st = '#E3CCD7'
        s += (f'<g fill="{body}" stroke="{st}" stroke-width="1.5">'
              f'<circle cx="{cx}" cy="{top + 18}" r="16"/>'
              f'<rect x="{cx - 6}" y="{top + 32}" width="12" height="10"/>'
              f'<path d="M{cx - 34},{top + 46} q0,-6 8,-6 h52 q8,0 8,6 l-4,74 q-1,10 -10,10 h-40 q-9,0 -10,-10 z"/>'
              f'<rect x="{cx - 50}" y="{top + 44}" width="13" height="78" rx="6.5" transform="rotate(8 {cx - 44} {top + 44})"/>'
              f'<rect x="{cx + 37}" y="{top + 44}" width="13" height="78" rx="6.5" transform="rotate(-8 {cx + 44} {top + 44})"/>'
              f'<rect x="{cx - 25}" y="{top + 128}" width="20" height="96" rx="10"/>'
              f'<rect x="{cx + 5}" y="{top + 128}" width="20" height="96" rx="10"/></g>')
        for zx, zy, on in [(cx, top + 98, True), (cx - 19, top + 124, True), (cx + 19, top + 124, False),
                           (cx, top + 66, False)]:
            if on:
                s += (f'<circle cx="{zx}" cy="{zy}" r="15" fill="{C["accent"]}" opacity=".18"/>'
                      f'<circle cx="{zx}" cy="{zy}" r="10" fill="{C["accent"]}"/>' + check_glyph(zx, zy + 1, '#FFFFFF', .8))
            else:
                s += (f'<circle cx="{zx}" cy="{zy}" r="10" fill="#FFFFFF" stroke="{C["accent"]}" stroke-width="1.5" '
                      'stroke-dasharray="3 2.5"/>')
        y = top + 236
        s += chips(16, y, ['✓ Bas-ventre', '✓ Bassin droit'], (0, 1), 10.5, 5, h=24, pad=8)
        s += chips(16, y + 30, ['Bas du dos', 'Cuisses', 'Autre'], (), 10.5, 5, h=24, pad=8)
        return s

    body = phone(48, 34, 270, 560, a) + phone(338, 64, 270, 560, b)
    x = 632
    tip = (t(x + 52, 82, 'Conseil du jour', 13, C['accent'], 700) +
           t(x + 18, 108, 'Vous avez dormi 1 h de moins', 12, C['ink']) +
           t(x + 18, 125, 'que d’habitude. Une soirée', 12, C['ink']) +
           t(x + 18, 142, 'au calme pourrait aider.', 12, C['ink']))
    body += card(x, 52, 226, 110, tip) + sparkle(x + 32, 77, 9, C['accent'])
    gy = 182
    g = t(x + 18, gy + 28, 'Habitudes', 13, C['ink'], 700)
    metrics = [('Sommeil', '6,5 h', .55), ('Stress', '2 / 3', .67), ('Énergie', '1 / 3', .33), ('Activité', '30 min', .4)]
    for i, (k, v, f) in enumerate(metrics):
        yy = gy + 52 + i * 30
        g += t(x + 18, yy, k, 11.5, C['muted']) + t(x + 208, yy, v, 11.5, C['ink'], 700, 'end')
        g += r(x + 18, yy + 7, 190, 6, 3, C['line']) + r(x + 18, yy + 7, 190 * f, 6, 3, PHASE[3] if i % 2 else PHASE[2])
    body += card(x, gy, 226, 178, g)
    cy = 380
    cu = (t(x + 18, cy + 26, 'Vos propres champs', 13, C['ink'], 700) +
          chips(x + 18, cy + 38, ['Café · 2 tasses', 'Yoga'], (0,), 11, 6, h=26, color=C['green']) +
          chips(x + 18, cy + 70, ['+ Nouveau champ'], (), 11, 6, h=26))
    body += card(x, cy, 226, 112, cu)
    write('journal.svg', canvas(880, 520, body, label='Saisie du ressenti, carte des douleurs et habitudes du jour'))


# ---------------------------------------------------------------- prévisions
def previsions():
    global C
    C = LIGHT

    def a(sw, sh):
        s = header(sw, 'Calendrier')
        y = 82
        s += t(16, y, 'Mes 12 prochains mois', 16, C['ink'], 700)
        s += t(16, y + 18, 'Règles possibles, marge comprise', 11, C['muted'])
        months = [('janv.', 23, 2), ('févr.', 20, 3), ('mars', 20, 3), ('avr.', 17, 4), ('mai', 15, 4), ('juin', 12, 5),
                  ('juil.', 10, 5)]
        y += 40
        x0, x1 = 56, sw - 16
        dw = (x1 - x0) / 31
        for i, (m, d, mg) in enumerate(months):
            yy = y + i * 34
            s += t(16, yy + 15, m, 11.5, C['ink'], 600)
            s += r(x0, yy + 4, x1 - x0, 16, 8, C['paper'], C['line'])
            if m == 'mars':
                s += r(x0 + 14 * dw, yy - 2, 8 * dw, 28, 6, '#DDF6F1', C['green'], 1.5, 'stroke-dasharray="4 3"')
            gid = uid('g')
            s += (f'<defs><linearGradient id="{gid}"><stop offset="0" stop-color="{PHASE[0]}" stop-opacity=".15"/>'
                  f'<stop offset=".5" stop-color="{PHASE[0]}" stop-opacity=".85"/>'
                  f'<stop offset="1" stop-color="{PHASE[0]}" stop-opacity=".15"/></linearGradient></defs>')
            s += r(x0 + (d - 1 - mg) * dw, yy + 4, (2 * mg + 1) * dw, 16, 8, f'url(#{gid})')
            s += f'<circle cx="{x0 + (d - .5) * dw:.1f}" cy="{yy + 12}" r="3.5" fill="#FFFFFF" stroke="{C["accent"]}" stroke-width="2"/>'
        y += 7 * 34 + 10
        s += r(16, y, sw - 32, 74, 14, C['soft'])
        s += t(28, y + 22, 'Séjour du 15 au 22 mars', 12, C['accent'], 700)
        s += t(28, y + 41, 'Règles possibles sur cette période.', 11.5, C['ink'])
        s += t(28, y + 58, 'Fenêtre estimée : 17 → 23 mars', 11.5, C['muted'])
        return s

    def b(sw, sh):
        s = header(sw, 'Journal')
        s += ring(sw / 2, 196, 82, 22, C, scale=.95)
        y = 300
        labels = [('Règles', 0), ('Folliculaire', 1), ('Ovulation', 2), ('Lutéale', 3)]
        for i, (l, p) in enumerate(labels):
            xx = 16 + (i % 2) * ((sw - 32) / 2 + 3)
            yy = y + (i // 2) * 32
            w = (sw - 32) / 2 - 3
            s += r(xx, yy, w, 26, 13, PHASE_SOFT[p]) + f'<circle cx="{xx + 13}" cy="{yy + 13}" r="4.5" fill="{PHASE[p]}"/>'
            s += t(xx + 23, yy + 17.5, l, 11, PHASE_INK[p], 700)
        y += 80
        s += t(sw / 2, y, '≈ Du 24 au 28 déc. · 3 cycles', 11.5, C['muted'], 400, 'middle')
        s += t(sw / 2, y + 18, 'Ne pas utiliser comme contraception', 10.5, C['muted'], 400, 'middle')
        return s

    body = phone(52, 40, 270, 560, b) + phone(342, 40, 270, 560, a)
    x = 636
    c1 = (t(x + 18, 80, 'Dès les premières règles', 13, C['ink'], 700) +
          t(x + 18, 100, 'Une plage très approximative,', 11.5, C['muted']) +
          t(x + 18, 116, 'affinée à chaque cycle.', 11.5, C['muted']))
    # frise
    fx, fy, fw = x + 18, 140, 190
    gid = uid('g')
    c1 += (f'<defs><linearGradient id="{gid}"><stop offset="0" stop-color="{PHASE[0]}" stop-opacity=".1"/>'
           f'<stop offset=".5" stop-color="{PHASE[0]}" stop-opacity=".9"/><stop offset="1" stop-color="{PHASE[0]}" stop-opacity=".1"/>'
           '</linearGradient></defs>')
    c1 += r(fx, fy, fw, 14, 7, C['line']) + r(fx + 20, fy, fw - 40, 14, 7, f'url(#{gid})')
    c1 += f'<circle cx="{fx + fw / 2}" cy="{fy + 7}" r="5" fill="#FFFFFF" stroke="{C["accent"]}" stroke-width="2.4"/>'
    c1 += t(fx + 20, fy + 32, '22 mars', 10.5, C['muted'], 400, 'middle') + t(fx + fw / 2, fy + 32, '≈ 29 mars', 11, C['accent'], 700, 'middle')
    c1 += t(fx + fw - 20, fy + 32, '5 avr.', 10.5, C['muted'], 400, 'middle')
    body += card(x, 52, 226, 142, c1)
    c2 = (t(x + 18, 240, 'Projections sur 12 mois', 13, C['ink'], 700) +
          t(x + 18, 260, 'dès 3 cycles complets,', 11.5, C['muted']) +
          t(x + 18, 276, 'avec une marge qui grandit', 11.5, C['muted']) +
          t(x + 18, 292, 'avec l’échéance.', 11.5, C['muted']))
    for i in range(3):
        c2 += r(x + 18 + i * 64, 306, 56, 22, 11, C['greenSoft']) + check_glyph(x + 34 + i * 64, 317, C['green'], .7)
        c2 += t(x + 54 + i * 64, 321, f'C{i + 1}', 10.5, C['green'], 700, 'middle')
    body += card(x, 214, 226, 132, c2)
    c3 = (t(x + 18, 394, 'Un voyage en vue ?', 13, C['ink'], 700) +
          t(x + 18, 414, 'Sélectionnez vos dates :', 11.5, C['muted']) +
          t(x + 18, 430, 'Lunea indique si vos règles', 11.5, C['muted']) +
          t(x + 18, 446, 'pourraient tomber pendant', 11.5, C['muted']) +
          t(x + 18, 462, 'le séjour.', 11.5, C['muted']))
    body += card(x, 366, 226, 116, c3)
    write('previsions.svg', canvas(880, 520, body, '#FFF4EC', '#FFEFF4',
                                   label='Cercle des phases, projections sur douze mois et simulateur de séjour'))


# ---------------------------------------------------------------- tendances
def tendances():
    global C
    C = LIGHT

    def a(sw, sh):
        s = header(sw, 'Analyses')
        y = 82
        s += t(16, y, 'Humeur et énergie par phase', 15, C['ink'], 700)
        s += t(16, y + 17, 'Moyenne de 0 à 3 · cycles terminés', 10.5, C['muted'])
        names = ['Règles', 'Folliculaire', 'Ovulation', 'Lutéale']
        mood = [1.6, .7, .6, 1.4]
        energy = [1.1, 2.4, 2.5, 1.6]
        y += 34
        for i, n in enumerate(names):
            yy = y + i * 44
            s += f'<circle cx="21" cy="{yy + 8}" r="4.5" fill="{PHASE[i]}"/>' + t(31, yy + 12, n, 11.5, PHASE_INK[i], 700)
            bw = sw - 32 - 34
            s += r(16, yy + 18, bw, 7, 3.5, C['line']) + r(16, yy + 18, bw * mood[i] / 3, 7, 3.5, '#C98AA7')
            s += r(16, yy + 29, bw, 7, 3.5, C['line']) + r(16, yy + 29, bw * energy[i] / 3, 7, 3.5, PHASE[i])
            s += t(sw - 16, yy + 25, f'{mood[i]:.1f}'.replace('.', ','), 9.5, C['muted'], 600, 'end')
            s += t(sw - 16, yy + 37, f'{energy[i]:.1f}'.replace('.', ','), 9.5, C['muted'], 600, 'end')
        y += 4 * 44 + 2
        s += r(16, y, 10, 6, 3, '#C98AA7') + t(30, y + 6, 'Inconfort émotionnel', 10, C['muted'])
        s += r(140, y, 10, 6, 3, PHASE[1]) + t(154, y + 6, 'Énergie', 10, C['muted'])
        y += 30
        s += t(16, y, 'Douleur par jour du cycle', 15, C['ink'], 700)
        y += 12
        freq = [.9, .8, .5, .2, 0, 0, 0, 0, .1, 0, 0, .1, .3, .4, .2, 0, 0, 0, .1, 0, 0, .1, .2, .2, .4, .6, .7, .5, .1,
                0, 0, None, None, None, None]
        cell = (sw - 32 - 6 * 4) / 7
        tones = ['#F4EEF2', '#F6C9D7', '#EC8FAB', '#DB2459', '#9E1240']
        for i, f in enumerate(freq):
            cx_, cy_ = 16 + (i % 7) * (cell + 4), y + (i // 7) * (cell * .72 + 4)
            col = '#FFFFFF' if f is None else tones[min(4, int(f * 5))] if f > 0 else tones[0]
            s += r(cx_, cy_, cell, cell * .72, 6, col, C['line'] if f is None else None)
            s += t(cx_ + cell / 2, cy_ + cell * .36 + 3.5, str(i + 1), 9.5,
                   '#FFFFFF' if f and f >= .6 else C['muted'], 600, 'middle')
        return s

    def b(sw, sh):
        s = header(sw, 'Analyses')
        y = 82
        s += t(16, y, 'Signes de fertilité', 15, C['ink'], 700)
        s += t(16, y + 17, 'Température basale · 1er → 14 déc.', 10.5, C['muted'])
        temps = [36.35, 36.4, 36.3, 36.45, None, 36.4, 36.35, 36.45, 36.7, 36.72, 36.78, 36.7, 36.82, 36.76]
        cx0, cw, cy0, ch = 34, sw - 50, y + 34, 130
        lo, hi = 36.2, 36.9

        def py(v):
            return cy0 + ch - (v - lo) / (hi - lo) * ch
        for v in [36.3, 36.5, 36.7, 36.9]:
            s += f'<line x1="{cx0}" x2="{cx0 + cw}" y1="{py(v):.1f}" y2="{py(v):.1f}" stroke="{C["line"]}" stroke-width="1"/>'
            s += t(cx0 - 4, py(v) + 3.5, f'{v:.1f}'.replace('.', ','), 9, C['muted'], 400, 'end')
        pts = [(cx0 + i * cw / 13, v) for i, v in enumerate(temps)]
        seg, segs = [], []
        for x_, v in pts:
            if v is None:
                segs.append(seg)
                seg = []
            else:
                seg.append((x_, py(v)))
        segs.append(seg)
        for sg in segs:
            if len(sg) > 1:
                s += ('<polyline fill="none" stroke="' + PHASE[3] + '" stroke-width="2.6" stroke-linejoin="round" points="' +
                      ' '.join(f'{a_:.1f},{b_:.1f}' for a_, b_ in sg) + '"/>')
        for x_, v in pts:
            if v is not None:
                s += f'<circle cx="{x_:.1f}" cy="{py(v):.1f}" r="3.6" fill="#FFFFFF" stroke="#694097" stroke-width="2"/>'
        sel = pts[8]
        s += f'<line x1="{sel[0]:.1f}" x2="{sel[0]:.1f}" y1="{cy0}" y2="{cy0 + ch}" stroke="{C["accent"]}" stroke-dasharray="3 3"/>'
        y = cy0 + ch + 18
        s += t(16, y + 10, 'Test LH', 10.5, C['muted'], 600)
        s += t(16, y + 34, 'Glaire', 10.5, C['muted'], 600)
        lh = {6: '+', 7: '+', 3: '–', 9: '–'}
        gl = {2: '#F4EEF2', 3: '#DDF6F1', 4: '#A8E7DD', 5: '#54CEBC', 6: '#54CEBC', 7: '#116A64', 8: '#A8E7DD', 10: '#F4EEF2'}
        for i in range(14):
            x_ = cx0 + i * cw / 13
            if i in lh:
                pos = lh[i] == '+'
                s += f'<circle cx="{x_:.1f}" cy="{y + 6}" r="7" fill="{C["accent"] if pos else C["paper"]}" stroke="{C["accent"]}"/>'
                s += t(x_, y + 10, lh[i], 10, '#FFFFFF' if pos else C['accent'], 700, 'middle')
            if i in gl:
                s += r(x_ - 6, y + 24, 12, 12, 4, gl[i])
        y += 58
        s += r(16, y, sw - 32, 52, 14, C['soft'])
        s += t(28, y + 21, 'Observation, pas une confirmation', 11, C['accent'], 700)
        s += t(28, y + 38, 'd’ovulation ni une contraception.', 11, C['ink'])
        return s

    body = phone(48, 34, 270, 560, a) + phone(338, 64, 270, 560, b)
    x = 632
    c1 = (t(x + 18, 80, 'Ce qui revient', 13, C['ink'], 700) +
          t(x + 18, 100, 'Souvent dans les 3 jours', 11.5, C['muted']) +
          t(x + 18, 116, 'avant les règles :', 11.5, C['muted']) +
          chips(x + 18, 128, ['Ballonnements · 3 / 3'], (0,), 11, 6, h=26, color=PHASE_INK[3]))
    body += card(x, 52, 226, 118, c1)
    c2 = (t(x + 18, 216, 'Sommeil et fatigue', 13, C['ink'], 700) +
          t(x + 18, 236, 'Fatigue signalée…', 11.5, C['muted']))
    for i, (lab, v, col) in enumerate([('< 7 h de sommeil', .62, PHASE[0]), ('≥ 7 h de sommeil', .24, PHASE[2])]):
        yy = 256 + i * 34
        c2 += t(x + 18, yy, lab, 11, C['ink']) + t(x + 208, yy, f'{int(v * 100)} %', 11, C['ink'], 700, 'end')
        c2 += r(x + 18, yy + 7, 190, 8, 4, C['line']) + r(x + 18, yy + 7, 190 * v, 8, 4, col)
    c2 += t(x + 18, 336, 'Pas de lien de cause à effet.', 10.5, C['muted'])
    body += card(x, 188, 226, 166, c2)
    c3 = (t(x + 18, 398, 'À en parler à un', 13, C['ink'], 700) +
          t(x + 18, 415, 'professionnel ?', 13, C['ink'], 700) +
          t(x + 18, 437, 'Repères descriptifs : cycles', 11, C['muted']) +
          t(x + 18, 452, 'très courts ou longs, douleurs', 11, C['muted']) +
          t(x + 18, 467, 'fortes, flux abondant…', 11, C['muted']))
    body += card(x, 372, 226, 112, c3)
    write('tendances.svg', canvas(880, 520, body, '#F3EEFF', '#FFF0F5',
                                  label='Humeur et énergie par phase, grille des symptômes, courbe de température'))


# ---------------------------------------------------------------- bilan
def bilan():
    global C
    C = LIGHT
    W, H = 880, 460
    px, py_, pw, ph = 60, 40, 340, 470
    doc = (r(0, 0, pw, ph, 10, '#FFFFFF', '#E9DDE3', 1, 'filter="url(#shadow)"') +
           logo(26, 26, 26) + t(62, 45, 'lunea', 20, C['accent'], 700, extra='letter-spacing="-0.8"') +
           t(pw - 26, 44, 'Bilan mensuel', 12, C['muted'], 600, 'end') +
           t(26, 92, 'Novembre 2026', 22, C['ink'], 700) +
           t(26, 112, 'comparé à octobre 2026', 12, C['muted']) +
           f'<line x1="26" x2="{pw - 26}" y1="130" y2="130" stroke="{C["line"]}"/>' +
           t(26, 152, 'Observation', 10.5, C['muted'], 700) + t(220, 152, 'Nov.', 10.5, C['muted'], 700, 'end') +
           t(pw - 26, 152, 'Oct.', 10.5, C['muted'], 700, 'end'))
    rows = [('Durée du cycle', '27 j', '30 j'), ('Jours de règles', '5', '4'), ('Flux abondant', '1 / 5 j', '2 / 4 j'),
            ('Douleur', '4 / 26 j', '6 / 24 j'), ('Fatigue', '7 / 26 j', '9 / 24 j'), ('Mal de tête', '2 / 26 j', '2 / 24 j'),
            ('Ballonnements', '3 / 26 j', '5 / 24 j')]
    for i, (k, a_, b_) in enumerate(rows):
        yy = 166 + i * 34
        if i % 2 == 0:
            doc += r(18, yy, pw - 36, 30, 8, '#FFF5F8')
        doc += t(26, yy + 20, k, 12.5, C['ink']) + t(220, yy + 20, a_, 12.5, C['accent'], 700, 'end') + t(pw - 26, yy + 20, b_, 12.5, C['muted'], 400, 'end')
    doc += t(26, ph - 28, 'Généré sur le téléphone · Données fictives', 10, C['muted'])
    body = f'<g transform="translate({px},{py_}) rotate(-3 {pw / 2} {ph / 2})">{doc}</g>'
    # bouton partager
    body += (f'<g filter="url(#soft)">{r(520, 392, 186, 46, 23, C["accent"])}</g>' +
             f'<path d="M542,424 v-12 m0,0 l-5,5 m5,-5 l5,5 M536,420 v6 h12 v-6" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" transform="translate(0,-2)"/>' +
             t(560, 420, 'Partager en PDF', 14, '#FFFFFF', 700))
    topics = ['Cycle', 'Phases du cycle', 'Règles irrégulières', 'Flux abondant', 'Sommeil', 'Activité',
              'Alimentation et fer', 'Douleurs', 'Humeur', 'Fertilité', 'Endométriose', 'SOPK', 'Périménopause',
              'Contraception d’urgence', 'Arrêt d’une contraception']
    x, y = 520, 70
    body += t(x, y, '15 fiches santé', 22, C['ink'], 700)
    body += t(x, y + 24, 'Lisibles hors ligne, avec les signes', 13, C['muted'])
    body += t(x, y + 42, 'qui doivent amener à consulter.', 13, C['muted'])
    cx, cy = x, y + 66
    palette = [(PHASE_SOFT[i], PHASE_INK[i]) for i in range(4)]
    for i, tp in enumerate(topics):
        w = tw(tp, 12.5) + 26
        if cx + w > W - 30:
            cx, cy = x, cy + 38
        bg, ink = palette[i % 4]
        body += r(cx, cy, w, 30, 15, bg) + t(cx + w / 2, cy + 19.5, tp, 12.5, ink, 600, 'middle')
        cx += w + 8
    write('bilan.svg', canvas(W, H, body, '#FFF2F6', '#FFF7EE',
                              label='Bilan mensuel en PDF et fiches santé consultables hors ligne'))


# ---------------------------------------------------------------- contraception
def contraception():
    global C
    C = LIGHT

    def a(sw, sh):
        s = header(sw, 'Contraception')
        y = 82
        s += t(16, y, 'Comparer les méthodes', 16, C['ink'], 700)
        s += chips(16, y + 12, ['Toutes', 'Hormonale', 'Sans hormones'], (0,), 10.5, 5, h=24, pad=8)
        y += 50
        s += t(16, y, 'Efficacité sur un an · courante / théorique', 10, C['green'], 700)
        meths = [('Implant', 'Hormonale · Jusqu’à 3 ans', 99.9, 99.9, False),
                 ('DIU au cuivre', 'Sans hormones · 4 à 10 ans', 99.2, 99.4, False),
                 ('Préservatif externe', 'Sans hormones · À chaque rapport', 85, 98, True)]
        y += 12
        for n, d, u, p, ist in meths:
            s += r(16, y, sw - 32, 98, 14, C['paper'], C['line'])
            s += t(28, y + 22, n, 13, C['ink'], 700)
            s += t(28, y + 39, d, 10.5, C['muted'])
            bw = sw - 56
            s += r(28, y + 50, bw, 8, 4, C['line']) + r(28, y + 50, bw * p / 100, 8, 4, '#A8E7DD') + r(28, y + 50, bw * u / 100, 8, 4, C['green'])
            s += t(28, y + 74, f'{u:g} % / {p:g} %'.replace('.', ','), 11.5, C['ink'], 700)
            s += t(sw - 28, y + 74, 'Protège des IST' if ist else 'Sans protection IST', 10, C['green'] if ist else C['muted'], 600 if ist else 400, 'end')
            y += 106
        return s

    def b(sw, sh):
        s = header(sw, 'Contraception')
        y = 82
        s += t(16, y, 'Trouver une pilule', 16, C['ink'], 700)
        s += r(16, y + 12, sw - 32, 36, 18, C['paper'], C['line'])
        s += f'<circle cx="34" cy="{y + 29}" r="5.5" fill="none" stroke="{C["muted"]}" stroke-width="1.8"/><path d="M38,{y + 33} l4,4" stroke="{C["muted"]}" stroke-width="1.8" stroke-linecap="round"/>'
        s += t(50, y + 34, 'lee', 12.5, C['ink'])
        y += 62
        s += r(16, y, sw - 32, 118, 14, C['paper'], C['line'])
        s += t(28, y + 22, 'Leeloo', 14, C['ink'], 700)
        s += t(28, y + 40, 'Lévonorgestrel 100 µg', 10.5, C['muted'])
        s += t(28, y + 54, '+ éthinylestradiol 20 µg', 10.5, C['muted'])
        s += t(28, y + 76, 'Effets indésirables possibles', 11, C['ink'], 700)
        s += t(28, y + 92, 'Très fréquents · maux de tête,', 10.5, C['muted'])
        s += t(28, y + 106, 'saignements entre les règles', 10.5, C['muted'])
        y += 132
        s += r(16, y, sw - 32, 150, 14, C['greenSoft'])
        s += t(28, y + 22, 'Veille ANSM', 13, C['green'], 700)
        s += t(sw - 28, y + 22, 'actualisée', 10, C['green'], 600, 'end')
        for i in range(3):
            yy = y + 40 + i * 36
            s += r(28, yy, sw - 56, 9, 4.5, '#B8E6DD') + r(28, yy + 14, (sw - 56) * (.7 - i * .12), 7, 3.5, '#CBEFE8')
        return s

    body = phone(48, 34, 270, 560, a) + phone(338, 64, 270, 560, b)
    x = 632
    c1 = (t(x + 18, 80, '17 méthodes comparées', 13, C['ink'], 700) +
          t(x + 18, 100, 'Efficacité, rythme, prix', 11.5, C['muted']) +
          t(x + 18, 116, 'indicatif et protection IST.', 11.5, C['muted']) +
          t(x + 18, 140, 'Jusqu’à 3 côte à côte.', 11.5, C['green'], 700))
    body += card(x, 52, 226, 110, c1)
    c2 = (t(x + 18, 208, 'Pilules françaises', 13, C['ink'], 700) +
          t(x + 18, 228, 'Composition, effets cités', 11.5, C['muted']) +
          t(x + 18, 244, 'par la notice, que faire en', 11.5, C['muted']) +
          t(x + 18, 260, 'cas d’oubli.', 11.5, C['muted']))
    body += card(x, 180, 226, 104, c2)
    c3 = (t(x + 18, 330, 'Votre journal reste à part', 13, C['ink'], 700) +
          t(x + 18, 350, 'Seuls les flux publics de', 11.5, C['muted']) +
          t(x + 18, 366, 'l’ANSM sont consultés. Aucune', 11.5, C['muted']) +
          t(x + 18, 382, 'recherche n’est envoyée.', 11.5, C['muted']))
    body += card(x, 302, 226, 104, c3) + icon_circle(x + 196, 324, 13, C['soft'], lock_glyph(x + 196, 324, C['accent'], .8))
    write('contraception.svg', canvas(880, 520, body, '#ECF8F5', '#F4EEFF',
                                      label='Comparateur de méthodes de contraception, fiches pilules et veille ANSM'))


# ---------------------------------------------------------------- douceur et discrétion
def douceur():
    global C
    C = LIGHT

    def lock(sw, sh):
        gid = uid('w')
        s = (f'<defs><linearGradient id="{gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5A2A82"/>'
             f'<stop offset="1" stop-color="#A3204F"/></linearGradient></defs>' + r(0, 0, sw, sh, 0, f'url(#{gid})'))
        s += sparkle(200, 120, 7, '#FFF1E3', .6) + sparkle(40, 210, 5, '#FFF1E3', .5)
        s += t(sw / 2, 70, 'mercredi 16 décembre', 12, '#FFFFFF', 500, 'middle', 'opacity=".9"')
        s += t(sw / 2, 132, '14:00', 58, '#FFFFFF', 300, 'middle', 'letter-spacing="-2"')
        y = 172

        def notif(y, title, lines):
            h = 52 + 16 * len(lines)
            o = r(10, y, sw - 20, h, 18, '#FFFFFF', extra='opacity=".94"')
            o += logo(22, y + 12, 18) + t(46, y + 25, 'LUNEA', 9.5, '#746776', 600, extra='letter-spacing=".6"')
            o += t(sw - 22, y + 25, 'maintenant', 9.5, '#746776', 400, 'end')
            o += t(22, y + 46, title, 12, C['ink'], 700)
            for i, l in enumerate(lines):
                o += t(22, y + 63 + 16 * i, l, 11.5, C['ink'])
            return o, h
        n1, h1 = notif(y, 'Un petit mot', ['Vous avez le droit d’aller', 'à votre rythme.'])
        s += n1
        n2, h2 = notif(y + h1 + 10, 'Lunea', ['Votre rappel personnel.'])
        s += n2
        return s

    def home(sw, sh):
        gid = uid('w')
        s = (f'<defs><linearGradient id="{gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FCE4EC"/>'
             f'<stop offset="1" stop-color="#E9E0FA"/></linearGradient></defs>' + r(0, 0, sw, sh, 0, f'url(#{gid})'))
        s += t(20, 22, '14:02', 10, C['ink'], 600)
        # widget privé
        wy = 54
        s += r(18, wy, 100, 100, 24, '#FFFFFF', extra='filter="url(#soft)"')
        s += f'<circle cx="68" cy="{wy + 44}" r="26" fill="none" stroke="{C["soft"]}" stroke-width="7"/>' + logo(56, wy + 32, 24)
        s += t(68, wy + 88, 'Journal', 10, C['muted'], 600, 'middle')
        # widget jour du cycle
        s += r(134, wy, 100, 100, 24, '#FFFFFF', extra='filter="url(#soft)"')
        s += f'<circle cx="184" cy="{wy + 44}" r="26" fill="none" stroke="{C["line"]}" stroke-width="7"/>'
        s += f'<path d="{arc(184, wy + 44, 26, -90, -90 + 360 * 17 / 28)}" fill="none" stroke="{C["accent"]}" stroke-width="7" stroke-linecap="round"/>'
        s += t(184, wy + 50, 'J17', 17, C['accent'], 700, 'middle')
        s += t(184, wy + 88, 'Jour du cycle', 10, C['muted'], 600, 'middle')
        s += t(68, wy + 122, 'Par défaut', 10.5, C['ink'], 700, 'middle')
        s += t(184, wy + 122, 'Si vous le choisissez', 10.5, C['ink'], 700, 'middle')
        # icônes d’apps fictives
        cols = ['#F6C9D7', '#CBEFE8', '#E3D6F7', '#FFE3C8']
        for i in range(8):
            cx_ = 30 + (i % 4) * 56
            cy_ = 230 + (i // 4) * 70
            s += r(cx_, cy_, 44, 44, 13, cols[i % 4], extra='opacity=".9"') + r(cx_ + 6, cy_ + 54, 32, 5, 2.5, '#C9B8C6')
        return s

    body = phone(48, 34, 270, 560, lock) + phone(338, 64, 270, 560, home)
    x = 632
    c1 = (t(x + 18, 80, 'Petits mots doux', 13, C['ink'], 700) +
          t(x + 18, 100, 'Le mercredi et le dimanche à', 11.5, C['muted']) +
          t(x + 18, 116, '14 h, un message bienveillant,', 11.5, C['muted']) +
          t(x + 18, 132, 'sans jamais citer votre journal.', 11.5, C['muted']))
    body += card(x, 52, 226, 102, c1)
    toggles = [('Verrouillage biométrique', True), ('Mode discret', True), ('Petits mots doux', True), ('Jour sur le widget', False)]
    c2 = t(x + 18, 200, 'Réglages', 13, C['ink'], 700)
    for i, (lab, on) in enumerate(toggles):
        yy = 222 + i * 36
        c2 += t(x + 18, yy + 13, lab, 11.5, C['ink'])
        c2 += r(x + 170, yy, 38, 22, 11, C['accent'] if on else C['line'])
        c2 += f'<circle cx="{x + (197 if on else 181)}" cy="{yy + 11}" r="8.5" fill="#FFFFFF"/>'
    body += card(x, 172, 226, 196, c2)
    c3 = (t(x + 18, 412, 'Discret par défaut', 13, C['ink'], 700) +
          t(x + 18, 432, 'Rappels au texte neutre,', 11.5, C['muted']) +
          t(x + 18, 448, 'widget privé à minuit.', 11.5, C['muted']))
    body += card(x, 386, 226, 82, c3)
    write('douceur.svg', canvas(880, 520, body, '#F7EEFF', '#FFEFF3',
                                label='Notification d’un petit mot doux, widgets privés et réglages de discrétion'))


# ---------------------------------------------------------------- thèmes
def themes():
    global C
    out = ''
    for i, (name, th) in enumerate([('Clair', LIGHT), ('Prune', PLUM), ('Sombre', DARK)]):
        def inner(sw, sh, th=th):
            global C
            prev = C
            C = th
            s = header(sw, 'Journal') + ring(sw / 2, 190, 78, 22, th, scale=.9)
            s += r(16, 300, sw - 32, 40, 20, th['accent']) + t(sw / 2, 325, 'Enregistrer', 13, th['on'], 700, 'middle')
            s += r(16, 352, sw - 32, 40, 20, th['soft']) + t(sw / 2, 377, 'Aujourd’hui', 13, th['accent'], 700, 'middle')
            C = prev
            return s
        x = 60 + i * 270
        C = LIGHT
        out += phone(x, 76, 220, 440, inner, th)
        w = tw(name, 14) + 52
        out += (f'<g filter="url(#soft)">{r(x + 110 - w / 2, 22, w, 34, 17, th["bg"], th["line"])}</g>' +
                f'<circle cx="{x + 110 - w / 2 + 19}" cy="39" r="6" fill="{th["accent"]}"/>' +
                t(x + 110 - w / 2 + 33, 44, name, 14, th['ink'], 700))
    write('themes.svg', canvas(880, 420, out, '#FBEFF5', '#EEE8FA',
                               label='Les thèmes Clair, Prune et Sombre'))


# ---------------------------------------------------------------- données
def donnees():
    global C
    C = LIGHT
    W, H = 880, 400
    body = ''

    def inner(sw, sh):
        s = header(sw, 'Plus')
        cx = sw / 2
        s += (f'<path d="M{cx},96 l52,20 v42 c0,40 -26,62 -52,74 c-26,-12 -52,-34 -52,-74 v-42 z" fill="{C["soft"]}" '
              f'stroke="{C["accent"]}" stroke-width="2.5"/>')
        s += lock_glyph(cx, 160, C['accent'], 2.6)
        s += t(cx, 262, 'Journal chiffré', 15, C['ink'], 700, 'middle')
        s += t(cx, 280, 'sur cet appareil', 12, C['muted'], 400, 'middle')
        s += chips(cx - 76, 302, ['Biométrie', 'Mode discret'], (), 10.5, 6, h=24, pad=9)
        return s
    body += phone(340, 46, 200, 400, inner)
    # gauche : pas de serveur
    lx = 40
    cloud = ('<path d="M{0},{1} a20,20 0 0 1 4,-39 a26,26 0 0 1 49,-6 a19,19 0 0 1 17,45 z" fill="#FFFFFF" stroke="#C9B8C6" stroke-width="2.5"/>')
    body += card(lx, 70, 250, 120, cloud.format(lx + 40, 150) +
                 f'<path d="M{lx + 52},{106} l50,48" stroke="{C["accent"]}" stroke-width="3.5" stroke-linecap="round"/>' +
                 t(lx + 134, 108, 'Aucun serveur', 13, C['ink'], 700) + t(lx + 134, 126, 'Aucun compte', 13, C['ink'], 700) +
                 t(lx + 134, 144, 'Aucune pub', 13, C['ink'], 700) + t(lx + 134, 162, 'Aucun traceur', 13, C['ink'], 700))
    srcs = ['Clue', 'Flo', 'Drip', 'Natural Cycles', 'CSV']
    c = t(lx + 18, 240, 'Importer votre historique', 13, C['ink'], 700)
    cx_, cy_ = lx + 18, 254
    for s_ in srcs:
        w = tw(s_, 11.5) + 22
        if cx_ + w > lx + 236:
            cx_, cy_ = lx + 18, cy_ + 32
        c += r(cx_, cy_, w, 26, 13, PHASE_SOFT[3]) + t(cx_ + w / 2, cy_ + 17.5, s_, 11.5, PHASE_INK[3], 600, 'middle')
        cx_ += w + 6
    body += card(lx, 212, 250, 118, c)
    body += (f'<path d="M292,270 C315,270 318,250 336,246" fill="none" stroke="{PHASE[3]}" stroke-width="2.5" '
             f'stroke-dasharray="5 5" stroke-linecap="round"/>')
    # droite : sauvegarde
    rx = 590
    fileic = (f'<g transform="translate({rx + 22},{92})"><path d="M0,0 h34 l14,14 v46 a6,6 0 0 1 -6,6 h-36 a6,6 0 0 1 -6,-6 v-54 a6,6 0 0 1 6,-6z" '
              f'fill="{C["soft"]}" stroke="{C["accent"]}" stroke-width="2"/>'
              + t(22, 46, '.lunea', 10, C['accent'], 700, 'middle') + '</g>')
    body += card(rx, 70, 250, 120, fileic + t(rx + 88, 110, 'Sauvegarde chiffrée', 13, C['ink'], 700) +
                 t(rx + 88, 128, 'Argon2id +', 11.5, C['muted']) + t(rx + 88, 144, 'XChaCha20-Poly1305', 11.5, C['muted']) +
                 t(rx + 88, 166, 'Phrase secrète à vous', 11.5, C['green'], 700))
    body += card(rx, 212, 250, 118, t(rx + 18, 240, 'Changer de téléphone', 13, C['ink'], 700) +
                 t(rx + 18, 260, 'Envoyez le fichier chiffré par', 11.5, C['muted']) +
                 t(rx + 18, 276, 'le partage du téléphone, puis', 11.5, C['muted']) +
                 t(rx + 18, 292, 'restaurez-le : doublons fusionnés,', 11.5, C['muted']) +
                 t(rx + 18, 308, 'valeurs locales conservées.', 11.5, C['muted']))
    body += (f'<path d="M546,190 C565,190 568,140 586,134" fill="none" stroke="{C["accent"]}" stroke-width="2.5" '
             f'stroke-dasharray="5 5" stroke-linecap="round"/>')
    write('donnees.svg', canvas(W, H, body, '#FFF0F5', '#EFF7F6',
                                label='Journal chiffré sur l’appareil, sauvegarde .lunea et import depuis d’autres applications'))


if __name__ == '__main__':
    for f in [hero, journal, previsions, tendances, bilan, contraception, douceur, themes, donnees]:
        f()
