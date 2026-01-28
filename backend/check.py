import robyn
import pkgutil

print("--- Robyn Package Structure ---")
# サブモジュールをリストアップ
package = robyn
for loader, module_name, is_pkg in pkgutil.walk_packages(package.__path__, package.__name__ + "."):
    print(module_name)

print("\n--- Top level attributes ---")
print(dir(robyn))