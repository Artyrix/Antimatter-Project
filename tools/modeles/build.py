# blender -b --factory-startup -P build.py -- <fichier> <modele>
import sys, os, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
f, m = sys.argv[sys.argv.index('--') + 1:][:2]
try: getattr(__import__(f), m)()
except Exception: traceback.print_exc(); os._exit(1)
