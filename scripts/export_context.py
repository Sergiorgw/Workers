import argparse
import os
import sys
from pathlib import Path


IGNORED_DIRECTORIES = {
    ".git",
    ".gradle",
    ".idea",
    ".next",
    ".nuxt",
    ".pytest_cache",
    ".ruff_cache",
    ".svelte-kit",
    ".venv",
    ".vite",
    "__pycache__",
    "bin",
    "build",
    "coverage",
    "dist",
    "dist-ssr",
    "intermediates",
    "node_modules",
    "obj",
    "outputs",
    "target",
    "venv",
}

IGNORED_FILES = {
    ".dockerignore",
    ".ds_store",
    ".gitignore",
    ".npmrc",
    ".pypirc",
    ".netrc",
    "local.properties",
    "npm-shrinkwrap.json",
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
}

IGNORED_SUFFIXES = {".jks", ".key", ".pem", ".p12", ".pfx", ".keystore"}
DEFAULT_MAX_FILE_SIZE_KB = 256


def is_ignored_file(path: Path, output_path: Path) -> bool:
    name = path.name.lower()
    return (
        path.resolve() == output_path
        or name.startswith(".env")
        or name.startswith("readme")
        or name in IGNORED_FILES
        or path.suffix.lower() in IGNORED_SUFFIXES
        or name in {"credentials.json", "secrets.json"}
    )


def read_text_file(path: Path) -> str | None:
    content = path.read_bytes()
    if content.startswith((b"\xff\xfe", b"\xfe\xff")):
        try:
            return content.decode("utf-16")
        except UnicodeDecodeError:
            return None
    if b"\x00" in content:
        return None
    try:
        return content.decode("utf-8-sig")
    except UnicodeDecodeError:
        return None


def collect_text_files(
    root: Path, output_path: Path, max_file_size: int
) -> tuple[list[Path], int, list[tuple[Path, int]]]:
    text_files = []
    skipped_binary = 0
    skipped_large = []

    for current, directories, filenames in os.walk(root, topdown=True):
        current_path = Path(current)
        directories[:] = sorted(
            directory
            for directory in directories
            if directory.lower() not in IGNORED_DIRECTORIES
            and not (current_path / directory).is_symlink()
        )

        for filename in sorted(filenames):
            path = current_path / filename
            if path.is_symlink() or is_ignored_file(path, output_path):
                continue
            try:
                file_size = path.stat().st_size
                if file_size > max_file_size:
                    skipped_large.append((path, file_size))
                    continue
                text = read_text_file(path)
            except OSError as error:
                print(f"No se pudo leer {path}: {error}", file=sys.stderr)
                continue
            if text is None:
                skipped_binary += 1
                continue
            text_files.append(path)

    return text_files, skipped_binary, skipped_large


def build_tree(root: Path, files: list[Path]) -> dict:
    tree = {}
    for path in files:
        relative_path = path.relative_to(root)
        node = tree
        for part in relative_path.parts[:-1]:
            node = node.setdefault(part, {})
        node[relative_path.name] = None
    return tree


def write_tree(output, tree: dict, prefix: str = "") -> None:
    entries = sorted(tree.items(), key=lambda entry: entry[0].lower())
    for index, (name, children) in enumerate(entries):
        last_entry = index == len(entries) - 1
        connector = "└── " if last_entry else "├── "
        output.write(f"{prefix}{connector}{name}{'/' if children is not None else ''}\n")
        if children is not None:
            extension = "    " if last_entry else "│   "
            write_tree(output, children, prefix + extension)


def export_project(root: Path, output_path: Path, max_file_size: int) -> int:
    files, skipped_binary, skipped_large = collect_text_files(
        root, output_path, max_file_size
    )
    tree = build_tree(root, files)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("w", encoding="utf-8", newline="\n") as output:
        output.write(f"# Contexto del proyecto: {root.name}\n\n")
        output.write(f"Archivos incluidos: {len(files)}\n")
        output.write(f"Archivos binarios omitidos: {skipped_binary}\n")
        output.write(
            f"Archivos omitidos por superar {max_file_size // 1024} KB: "
            f"{len(skipped_large)}\n"
        )
        if skipped_large:
            for path, file_size in skipped_large:
                relative_path = path.relative_to(root).as_posix()
                output.write(f"- {relative_path} ({file_size // 1024} KB)\n")
        output.write("\n")
        output.write("## Arbol de carpetas y archivos incluidos\n\n")
        output.write(f"{root.name}/\n")
        write_tree(output, tree)

        output.write("\n## Contenido de los archivos\n")
        for path in files:
            relative_path = path.relative_to(root).as_posix()
            output.write(f"\n{'=' * 80}\n")
            output.write(f"INICIO DEL ARCHIVO: {relative_path}\n")
            output.write(f"{'=' * 80}\n\n")
            try:
                text = read_text_file(path)
            except OSError as error:
                print(f"No se pudo leer {path}: {error}", file=sys.stderr)
                output.write(f"[Error al leer el archivo: {error}]\n")
                continue
            if text is None:
                output.write("[El archivo ya no se puede decodificar como texto.]\n")
                continue
            output.write(text)
            if not text.endswith("\n"):
                output.write("\n")

    print(f"Contexto guardado en: {output_path}")
    print(f"Archivos de texto incluidos: {len(files)}")
    print(f"Archivos binarios omitidos: {skipped_binary}")
    print(f"Archivos grandes omitidos: {len(skipped_large)}")
    return len(files)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Exporta el arbol y el contenido textual del proyecto a un TXT."
    )
    parser.add_argument(
        "root",
        nargs="?",
        type=Path,
        default=Path(__file__).resolve().parent.parent,
        help="Carpeta raiz del proyecto (por defecto, la raiz del proyecto).",
    )
    parser.add_argument(
        "-o",
        "--output",
        type=Path,
        help="Ruta del TXT generado (por defecto, contexto_proyecto.txt en la raiz).",
    )
    parser.add_argument(
        "--max-file-size-kb",
        type=int,
        default=DEFAULT_MAX_FILE_SIZE_KB,
        help=(
            "Tamaño máximo por archivo en KB (por defecto: "
            f"{DEFAULT_MAX_FILE_SIZE_KB} KB)."
        ),
    )
    args = parser.parse_args()

    root = args.root.resolve()
    if not root.is_dir():
        parser.error(f"La carpeta raiz no existe o no es un directorio: {root}")
    if args.max_file_size_kb <= 0:
        parser.error("--max-file-size-kb debe ser mayor que cero.")
    output_path = args.output.resolve() if args.output else root / "contexto_proyecto.txt"
    export_project(root, output_path, args.max_file_size_kb * 1024)


if __name__ == "__main__":
    main()
