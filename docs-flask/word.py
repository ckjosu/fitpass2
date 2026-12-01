"""Genera la documentación de Gymred en Word (.docx) a partir del mismo proyecto.

No hay un Word escrito a mano: cada vez que se pide, el archivo se arma de nuevo con
  - las páginas Markdown de docs/ (en el mismo orden que el menú),
  - las rutas de la API, leídas en vivo de su contrato OpenAPI,
  - las tablas de la base, leídas de los scripts SQL.
Si alguien cambia un .md, agrega una ruta en la API o un script SQL, el siguiente Word
ya sale con el cambio.

Se usa de dos formas:
  - Desde la página: botón "Descargar en Word" (ruta /documentacion.docx).
  - Desde la terminal:  python word.py   -> escribe Gymred_documentacion.docx
"""
import io
import re
from datetime import datetime

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor

NARANJA = RGBColor(0xC2, 0x41, 0x0C)
GRIS = RGBColor(0x59, 0x59, 0x59)
INLINE = re.compile(r"(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))")


def _texto(parrafo, texto):
    """Agrega texto con **negritas**, `código` y [enlaces](url) a un párrafo."""
    for parte in INLINE.split(texto):
        if not parte:
            continue
        if parte.startswith("**"):
            parrafo.add_run(parte[2:-2]).bold = True
        elif parte.startswith("`"):
            run = parrafo.add_run(parte[1:-1])
            run.font.name = "Consolas"
            run.font.size = Pt(9.5)
        elif parte.startswith("["):
            m = re.match(r"\[([^\]]+)\]\(([^)]+)\)", parte)
            parrafo.add_run(f"{m.group(1)} ({m.group(2)})")
        else:
            parrafo.add_run(parte)


def _encabezado_tabla(celda):
    sombra = OxmlElement("w:shd")
    sombra.set(qn("w:val"), "clear")
    sombra.set(qn("w:color"), "auto")
    sombra.set(qn("w:fill"), "1E1E1E")
    celda._tc.get_or_add_tcPr().append(sombra)
    for p in celda.paragraphs:
        for r in p.runs:
            r.bold = True
            r.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)


def _tabla(doc, filas):
    filas = [[c.strip() for c in f.strip().strip("|").split("|")] for f in filas]
    filas = [f for f in filas if not all(re.fullmatch(r":?-{2,}:?", c) for c in f)]
    if not filas:
        return
    cols = max(len(f) for f in filas)
    t = doc.add_table(rows=0, cols=cols)
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    for i, fila in enumerate(filas):
        celdas = t.add_row().cells
        for j in range(cols):
            p = celdas[j].paragraphs[0]
            _texto(p, fila[j] if j < len(fila) else "")
            for r in p.runs:
                r.font.size = Pt(9.5)
        if i == 0:
            for c in celdas:
                _encabezado_tabla(c)
    doc.add_paragraph()


def _markdown(doc, texto, nivel_base=1):
    lineas = texto.splitlines()
    i = 0
    while i < len(lineas):
        linea = lineas[i]
        if linea.startswith("```"):
            lenguaje = linea[3:].strip()
            bloque = []
            i += 1
            while i < len(lineas) and not lineas[i].startswith("```"):
                bloque.append(lineas[i])
                i += 1
            i += 1
            if lenguaje == "mermaid":
                p = doc.add_paragraph()
                r = p.add_run("[Diagrama: se ve dibujado en la página web de la documentación]")
                r.italic = True
                r.font.color.rgb = GRIS
            else:
                p = doc.add_paragraph()
                r = p.add_run("\n".join(bloque))
                r.font.name = "Consolas"
                r.font.size = Pt(9)
            continue
        if linea.startswith("|"):
            filas = []
            while i < len(lineas) and lineas[i].startswith("|"):
                filas.append(lineas[i])
                i += 1
            _tabla(doc, filas)
            continue
        m = re.match(r"(#{1,6})\s+(.*)", linea)
        if m:
            nivel = min(len(m.group(1)) - 1 + nivel_base, 4)
            doc.add_heading(m.group(2).strip(), level=nivel)
        elif re.match(r"\s*[-*]\s+", linea):
            p = doc.add_paragraph(style="List Bullet")
            _texto(p, re.sub(r"^\s*[-*]\s+", "", linea))
        elif re.match(r"\s*\d+\.\s+", linea):
            p = doc.add_paragraph(style="List Number")
            _texto(p, re.sub(r"^\s*\d+\.\s+", "", linea))
        elif linea.startswith(">"):
            p = doc.add_paragraph()
            _texto(p, linea.lstrip("> "))
            for r in p.runs:
                r.italic = True
        elif linea.strip():
            # Junta las líneas seguidas de un mismo párrafo
            partes = [linea.strip()]
            while (i + 1 < len(lineas) and lineas[i + 1].strip()
                   and not re.match(r"(#|\||```|\s*[-*]\s|\s*\d+\.\s|>)", lineas[i + 1])):
                i += 1
                partes.append(lineas[i].strip())
            _texto(doc.add_paragraph(), " ".join(partes))
        i += 1


def generar(paginas, leer_md, contrato_api, en_vivo, tablas):
    """Arma el Word y lo regresa como bytes.

    paginas: lista (ruta, archivo_md, titulo) del menú.
    leer_md: función que recibe el nombre del .md y regresa su texto.
    contrato_api: contrato OpenAPI (dict). en_vivo: si se leyó de la API en ese momento.
    tablas: dict {tabla: {"archivo", "columnas": [{"nombre", "tipo"}]}}.
    """
    doc = Document()
    estilo = doc.styles["Normal"]
    estilo.font.name = "Arial"
    estilo.font.size = Pt(11)
    for n in range(1, 5):
        h = doc.styles[f"Heading {n}"]
        h.font.name = "Arial"
        h.font.color.rgb = NARANJA if n == 1 else RGBColor(0x1E, 0x1E, 0x1E)

    ahora = datetime.now().strftime("%d-%m-%Y %H:%M")
    doc.add_heading("Gymred · Documentación del proyecto", level=0)
    p = doc.add_paragraph()
    r = p.add_run(f"Equipo TacoCoders · ITESCAM\nGenerado automáticamente el {ahora} "
                  "a partir de los archivos del repositorio, la API y los scripts SQL.")
    r.font.color.rgb = GRIS

    for ruta, archivo, titulo in paginas:
        if archivo:
            doc.add_page_break()
            texto = leer_md(archivo)
            # El primer título del .md ya es el nombre de la sección
            if not texto.lstrip().startswith("# "):
                doc.add_heading(titulo, level=1)
            _markdown(doc, texto)
        elif ruta == "api":
            doc.add_page_break()
            doc.add_heading("Rutas de la API", level=1)
            origen = "leído en vivo de la API" if en_vivo else "copia guardada en docs/openapi.json"
            doc.add_paragraph(f"Lista generada del contrato OpenAPI ({origen}). "
                              "Las rutas con candado piden iniciar sesión (token).")
            filas = ["| Método | Ruta | Para qué sirve | Candado |"]
            for camino, metodos in contrato_api.get("paths", {}).items():
                for metodo, info in metodos.items():
                    if metodo in ("get", "post", "put", "patch", "delete"):
                        filas.append(f"| {metodo.upper()} | `{camino}` | {info.get('summary', '')} | "
                                     f"{'Sí' if info.get('security') else 'No'} |")
            _tabla(doc, filas)
            doc.add_paragraph(f"Total: {len(filas) - 1} rutas.")
        elif ruta == "estado":
            pass

    doc.add_page_break()
    doc.add_heading("Tablas de la base de datos", level=1)
    doc.add_paragraph(f"Generado de los scripts SQL del repositorio: {len(tablas)} tablas.")
    for nombre, info in tablas.items():
        doc.add_heading(nombre, level=3)
        filas = ["| Columna | Tipo |"] + [f"| {c['nombre']} | {c['tipo']} |" for c in info["columnas"]]
        _tabla(doc, filas)

    salida = io.BytesIO()
    doc.save(salida)
    return salida.getvalue()


if __name__ == "__main__":
    import app as servidor  # usa las mismas funciones que la página
    from pathlib import Path

    contrato, en_vivo = servidor.contrato_api()
    datos = generar(servidor.PAGINAS, servidor.texto_markdown, contrato, en_vivo, servidor.tablas_sql())
    destino = Path(__file__).resolve().parent / "Gymred_documentacion.docx"
    destino.write_bytes(datos)
    print(f"Listo: {destino.name} ({len(datos) // 1024} KB)")
