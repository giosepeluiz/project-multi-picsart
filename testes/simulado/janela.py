# Uso: janela.py foto <arquivo.png>  |  janela.py clique <x> <y>  |  janela.py area
# Fotografa a janela do app no X11, clica nela de verdade ou diz o que há na área de transferência.
import ctypes
import sys
import gi
gi.require_version('Gdk', '3.0'); gi.require_version('Gtk', '3.0'); gi.require_version('GdkX11', '3.0')
from gi.repository import Gdk, GdkPixbuf, GdkX11, Gtk

if sys.argv[1] == 'area':
    d = Gtk.Clipboard.get(Gdk.SELECTION_CLIPBOARD).wait_for_contents(Gdk.Atom.intern('image/png', False))
    if not d or d.get_length() <= 0:
        print('vazia'); sys.exit()
    c = GdkPixbuf.PixbufLoader.new(); c.write(d.get_data()); c.close()
    print('image/png %dx%d' % (c.get_pixbuf().get_width(), c.get_pixbuf().get_height()))
    sys.exit()

x = ctypes.CDLL('libX11.so.6'); U = ctypes.c_ulong
x.XOpenDisplay.restype = ctypes.c_void_p; x.XDefaultRootWindow.restype = U; x.XDefaultRootWindow.argtypes = [ctypes.c_void_p]
x.XQueryTree.argtypes = [ctypes.c_void_p, U] + [ctypes.c_void_p] * 4
x.XFetchName.argtypes = [ctypes.c_void_p, U, ctypes.POINTER(ctypes.c_char_p)]
d = x.XOpenDisplay(None)
def titulo(w):
    n = ctypes.c_char_p()
    return n.value if x.XFetchName(d, w, ctypes.byref(n)) else b''
def filhas(w):
    raiz, mae, lista, n = U(), U(), ctypes.POINTER(U)(), ctypes.c_uint()
    x.XQueryTree(d, w, ctypes.byref(raiz), ctypes.byref(mae), ctypes.byref(lista), ctypes.byref(n))
    return [lista[i] for i in range(n.value)]
tela, fila, achou = Gdk.Display.get_default(), filhas(x.XDefaultRootWindow(d)), None
while fila:
    w = fila.pop(0); fila += filhas(w)
    if titulo(w) != b'Multi PicsArt':
        continue
    g = GdkX11.X11Window.foreign_new_for_display(tela, w)
    if g and g.is_viewable() and g.get_width() > 600:
        achou = g
if not achou:
    print('sem janela'); sys.exit(1)
if sys.argv[1] == 'clique':
    # O site e o app só aceitam cliques reais. O X11 do WSL não deixa mover o mouse: o evento vai direto à janela
    # (o app precisa ter sido aberto com GDK_CORE_DEVICE_EVENTS=1).
    class Botao(ctypes.Structure):
        _fields_ = [('type', ctypes.c_int), ('serial', U), ('send_event', ctypes.c_int), ('display', ctypes.c_void_p), ('window', U), ('root', U), ('subwindow', U),
                    ('time', U), ('x', ctypes.c_int), ('y', ctypes.c_int), ('x_root', ctypes.c_int), ('y_root', ctypes.c_int), ('state', ctypes.c_uint), ('button', ctypes.c_uint), ('same_screen', ctypes.c_int), ('sobra', ctypes.c_long * 24)]
    import time
    _, l, a = achou.get_origin(); px, py = int(sys.argv[2]), int(sys.argv[3]); alvo = achou.get_xid()
    x.XSendEvent.argtypes = [ctypes.c_void_p, U, ctypes.c_int, ctypes.c_long, ctypes.c_void_p]; x.XSync.argtypes = [ctypes.c_void_p, ctypes.c_int]
    # Entrar vem antes: sem ele o GTK não sabe que o mouse está sobre a janela. Nele, os campos do fim têm outro sentido (modo, detalhe).
    for tipo, mascara, estado, qual in [(7, 16, 0, 3), (6, 64, 0, 0), (4, 4, 0, 1), (5, 8, 256, 1)]:  # entrar, mover, apertar, soltar
        e = Botao(type=tipo, send_event=1, display=d, window=alvo, root=x.XDefaultRootWindow(d), time=int(time.monotonic() * 1000) & 0xffffffff, x=px, y=py, x_root=l + px, y_root=a + py, state=estado, button=qual, same_screen=1)
        x.XSendEvent(d, alvo, 1, mascara, ctypes.byref(e)); x.XSync(d, 0); time.sleep(0.08)
    sys.exit()
p = Gdk.pixbuf_get_from_window(achou, 0, 0, achou.get_width(), achou.get_height()); p.savev(sys.argv[2], 'png', [], [])
print('janela %dx%d' % (p.get_width(), p.get_height()))
