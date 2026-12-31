// Keep Aedovox as the host process for AppKit, Launch Services and macOS privacy.
#import <Cocoa/Cocoa.h>
#include <dlfcn.h>

int main(void) {
    @autoreleasepool {
        NSDictionary *cfg = [NSBundle mainBundle].infoDictionary[@"AedovoxRuntime"];
        NSString *python = cfg[@"python"], *script = cfg[@"script"];
        NSString *library = cfg[@"library"];
        NSString *log = cfg[@"log"];
        if (log.length) {
            freopen(log.fileSystemRepresentation, "a", stderr);
            dup2(STDERR_FILENO, STDOUT_FILENO);
        }
        void *handle = library.length ? dlopen(library.fileSystemRepresentation, RTLD_NOW | RTLD_GLOBAL) : NULL;
        int (*run)(int, char **) = handle ? dlsym(handle, "Py_BytesMain") : NULL;
        if (!run || ![[NSFileManager defaultManager] fileExistsAtPath:script] ||
            ![[NSFileManager defaultManager] fileExistsAtPath:python]) {
            NSAlert *alert = [NSAlert new];
            alert.messageText = @"No se pudo iniciar Aedovox";
            alert.informativeText = @"Volvé a abrir Abrir Aedovox.command desde la carpeta descomprimida para reparar el enlace.";
            [alert runModal];
            return 1;
        }
        for (NSString *key in @[@"AEDOVOX_MODELS", @"AEDOVOX_ENGINE_PYTHON", @"HF_HOME"]) {
            NSString *value = cfg[key];
            if (value.length) setenv(key.UTF8String, value.fileSystemRepresentation, 1);
        }
        unsetenv("PYTHONHOME");
        unsetenv("PYTHONPATH");
        setenv("__PYVENV_LAUNCHER__", python.fileSystemRepresentation, 1);
        [[NSFileManager defaultManager] changeCurrentDirectoryPath:script.stringByDeletingLastPathComponent];
        char *args[] = {strdup(python.fileSystemRepresentation), "-s", strdup(script.fileSystemRepresentation), NULL};
        return run(3, args);
    }
}
