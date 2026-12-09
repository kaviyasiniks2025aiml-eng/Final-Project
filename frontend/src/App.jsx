import { useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";
import { ShoppingCart, Utensils, ClipboardList, ShieldCheck, Plus, Minus, RefreshCw } from "lucide-react";
import { API, SOCKET_URL } from "./services/api";

const money = n => `₹${Number(n || 0).toFixed(2)}`;

export default function App() {
  const [foods, setFoods] = useState([]);
  const [orders, setOrders] = useState([]);
  const [cart, setCart] = useState([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [tab, setTab] = useState("menu");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function loadFoods() {
    try { const { data } = await API.get("/foods"); setFoods(data); }
    catch { setNotice("Cannot load menu. Check that backend and MongoDB are running."); }
  }
  async function loadOrders() {
    try { const { data } = await API.get("/orders"); setOrders(data); }
    catch { setNotice("Cannot load orders. Check backend connection."); }
  }
  useEffect(() => {
    loadFoods(); loadOrders();
    const socket = io(SOCKET_URL);
    socket.on("order:new", order => setOrders(prev => [order, ...prev.filter(x => x._id !== order._id)]));
    socket.on("order:updated", order => setOrders(prev => prev.map(x => x._id === order._id ? order : x)));
    return () => socket.disconnect();
  }, []);

  const total = useMemo(() => cart.reduce((sum, x) => sum + x.price * x.quantity, 0), [cart]);
  function add(food) {
    setCart(prev => {
      const found = prev.find(x => x._id === food._id);
      return found ? prev.map(x => x._id === food._id ? { ...x, quantity: x.quantity + 1 } : x)
        : [...prev, { ...food, quantity: 1 }];
    });
  }
  function changeQty(id, delta) {
    setCart(prev => prev.map(x => x._id === id ? { ...x, quantity: x.quantity + delta } : x).filter(x => x.quantity > 0));
  }
  async function placeOrder() {
    if (!name.trim()) return setNotice("Enter your name before placing the order.");
    if (!cart.length) return setNotice("Your cart is empty.");
    setBusy(true);
    try {
      const { data } = await API.post("/orders", {
        studentName: name, studentEmail: email,
        items: cart.map(x => ({ foodId: x._id, quantity: x.quantity }))
      });
      setOrders(prev => [data, ...prev]);
      setCart([]);
      setNotice(`Order placed successfully! Your order ID: ${data._id}`);
      setTab("orders");
    } catch (e) { setNotice(e.response?.data?.message || "Order failed. Try again."); }
    finally { setBusy(false); }
  }
  async function updateStatus(id, status) {
    try { await API.patch(`/orders/${id}/status`, { status }); }
    catch (e) { setNotice(e.response?.data?.message || "Status update failed."); }
  }
  async function addDemoFood() {
    const foodName = prompt("Food name?");
    if (!foodName) return;
    const price = Number(prompt("Price in rupees?"));
    if (!Number.isFinite(price) || price < 0) return setNotice("Enter a valid price.");
    try { await API.post("/foods", { name: foodName, price, category: "Snacks", available: true }); await loadFoods(); }
    catch (e) { setNotice(e.response?.data?.message || "Could not add food."); }
  }
  async function deleteFood(id) {
    if (!confirm("Delete this food item?")) return;
    try { await API.delete(`/foods/${id}`); await loadFoods(); }
    catch (e) { setNotice(e.response?.data?.message || "Delete failed."); }
  }

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><div className="brand-icon"><Utensils size={22}/></div><div><b>Campus Canteen</b><small>Fresh food · Easy ordering</small></div></div>
      <div className="live"><span/> LIVE ORDER UPDATES</div>
    </header>
    <main className="layout">
      <section className="intro"><div><p className="eyebrow">YOUR CAMPUS, YOUR FOOD</p><h1>Good food.<br/><em>No waiting in line.</em></h1><p>Choose your favourites, place an order, and track its progress.</p></div><div className="hero-art">🍱</div></section>
      {notice && <div className="notice">{notice}<button onClick={() => setNotice("")}>×</button></div>}
      <nav className="tabs">
        <button className={tab === "menu" ? "active" : ""} onClick={() => setTab("menu")}><Utensils size={17}/> Menu</button>
        <button className={tab === "cart" ? "active" : ""} onClick={() => setTab("cart")}><ShoppingCart size={17}/> Cart ({cart.reduce((s,x)=>s+x.quantity,0)})</button>
        <button className={tab === "orders" ? "active" : ""} onClick={() => {setTab("orders");loadOrders();}}><ClipboardList size={17}/> Orders</button>
        <button className={tab === "admin" ? "active" : ""} onClick={() => {setTab("admin");loadOrders();}}><ShieldCheck size={17}/> Admin</button>
      </nav>

      {tab === "menu" && <section><div className="section-head"><div><p className="eyebrow">MADE FOR YOU</p><h2>Today's menu</h2></div><button className="subtle" onClick={loadFoods}><RefreshCw size={15}/> Refresh</button></div>
        {!foods.length ? <div className="empty">No food items yet. Open Admin and add your first menu item.</div> :
        <div className="food-grid">{foods.filter(f=>f.available).map(food=><article className="food-card" key={food._id}><div className="food-image">{food.image ? <img src={food.image} alt={food.name}/> : "🍽️"}</div><div className="food-info"><span className="category">{food.category}</span><h3>{food.name}</h3><p>{food.description || "Freshly prepared at our campus canteen."}</p><div className="food-bottom"><b>{money(food.price)}</b><button className="add-btn" onClick={()=>add(food)}><Plus size={16}/> Add</button></div></div></article>)}</div>}</section>}

      {tab === "cart" && <section className="panel"><div className="section-head"><div><p className="eyebrow">READY WHEN YOU ARE</p><h2>Your cart</h2></div></div>
        {!cart.length ? <div className="empty">Your cart is empty. Go to Menu and add something delicious.</div> : <>
          {cart.map(x=><div className="cart-row" key={x._id}><div><b>{x.name}</b><small>{money(x.price)} each</small></div><div className="qty"><button onClick={()=>changeQty(x._id,-1)}><Minus size={14}/></button><b>{x.quantity}</b><button onClick={()=>changeQty(x._id,1)}><Plus size={14}/></button></div><strong>{money(x.price*x.quantity)}</strong></div>)}
          <div className="total"><span>Total</span><b>{money(total)}</b></div>
          <div className="checkout"><input placeholder="Student name *" value={name} onChange={e=>setName(e.target.value)}/><input placeholder="Email (optional)" value={email} onChange={e=>setEmail(e.target.value)}/><button className="primary" disabled={busy} onClick={placeOrder}>{busy ? "Placing..." : "Place order · "+money(total)}</button></div>
        </>}</section>}

      {tab === "orders" && <section className="panel"><div className="section-head"><div><p className="eyebrow">FOLLOW YOUR FOOD</p><h2>Order tracking</h2></div><button className="subtle" onClick={loadOrders}><RefreshCw size={15}/> Refresh</button></div>
        {!orders.length ? <div className="empty">No orders yet.</div> : orders.map(o=><div className="order-card" key={o._id}><div className="order-top"><div><b>{o.studentName}</b><small>Order #{o._id.slice(-7)} · {new Date(o.createdAt).toLocaleString()}</small></div><span className={`status ${o.status.toLowerCase()}`}>{o.status}</span></div><p>{o.items.map(i=>`${i.name} × ${i.quantity}`).join(" · ")}</p><strong>{money(o.totalAmount)}</strong></div>)}
      </section>}

      {tab === "admin" && <section className="panel"><div className="section-head"><div><p className="eyebrow">CANTEEN MANAGEMENT</p><h2>Admin dashboard</h2></div><button className="primary" onClick={addDemoFood}><Plus size={16}/> Add food</button></div>
        <p className="admin-warning">Demo admin screen: this starter project does not yet include admin login or role-based access. Add authentication before deploying publicly.</p>
        <h3 className="subheading">Menu management</h3>{foods.map(f=><div className="admin-row" key={f._id}><div><b>{f.name}</b><small>{money(f.price)} · {f.available ? "Available" : "Unavailable"}</small></div><button className="danger" onClick={()=>deleteFood(f._id)}>Delete</button></div>)}
        <h3 className="subheading">Incoming orders</h3>{orders.map(o=><div className="admin-row" key={o._id}><div><b>{o.studentName} · {money(o.totalAmount)}</b><small>{o.items.map(i=>`${i.name} × ${i.quantity}`).join(", ")}</small></div><select value={o.status} onChange={e=>updateStatus(o._id,e.target.value)}>{["Placed","Preparing","Ready","Collected","Cancelled"].map(s=><option key={s}>{s}</option>)}</select></div>)}
      </section>}
    </main>
    <footer>© {new Date().getFullYear()} Campus Canteen · Built for campus life</footer>
  </div>;
}