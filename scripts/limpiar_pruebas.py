"""Limpieza local después de validar la distribución completa."""
def limpiar(dist, nombres):
    pruebas = dist / "pruebas"
    if not pruebas.exists() or pruebas.resolve() != pruebas:
        return
    # Solo nombres del empaquetador. Nunca recorrer otras carpetas ni seguir enlaces.
    for nombre in sorted(nombres):
        candidato = pruebas / nombre
        if candidato.is_symlink() or not candidato.is_file():
            continue
        if candidato.stat().st_mtime_ns > (dist / nombre).stat().st_mtime_ns:
            print("Se conserva una prueba más reciente", nombre)
            continue
        candidato.unlink()
        print("Prueba eliminada", nombre)
