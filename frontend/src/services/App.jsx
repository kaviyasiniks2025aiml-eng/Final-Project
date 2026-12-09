import { useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";
import API, { getMenu, loginUser, registerUser } from "../Api.jsx";

const TOKEN_KEY = "canteen-token";
const STATUSES = [
  "Placed",
  "Accepted",
  "Preparing",
  "Ready for Pickup",
  "Completed",
  "Cancelled",
];
const apiBaseUrl =
  import.meta.env.VITE_API_URL ||
  "https://college-2gvg.onrender.com/api";
const socketUrl =
  import.meta.env.VITE_SOCKET_URL ||
  apiBaseUrl.replace(/\/api\/?$/, "");
const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function AuthPage({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response =
        mode === "login"
          ? await loginUser({ email: form.email, password: form.password })
          : await registerUser(form);
      onLogin(response);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || "Could not connect. Try again."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="brand-icon auth-icon" aria-hidden="true">🍽️</div>
        <p className="eyebrow">COLLEGE CANTEEN FOOD ORDERING SYSTEM</p>
        <h1>{mode === "login" ? "Welcome back" : "Create your student account"}</h1>
        <p className="auth-copy">
          {mode === "login"
            ? "Sign in to order food and track your orders."
            : "Register as a student to start ordering."}
        </p>
        {error && <div className="error-message" role="alert">{error}</div>}
        <form className="auth-form" onSubmit={submit}>
          {mode === "register" && (
            <label>
              Full name
              <input
                autoComplete="name"
                required
                maxLength={100}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </label>
          )}
          <label>
            Email
            <input
              type="email"
              autoComplete="email"
              required
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
          </label>
          <label>
            Password
            <div className="password-field">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                minLength={mode === "register" ? 8 : undefined}
                required
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
              />
              <button
                className="password-toggle"
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            {mode === "register" && <small>Use at least 8 characters.</small>}
          </label>
          <button className="primary auth-submit" disabled={busy}>
            {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>
        <button
          className="auth-switch"
          onClick={() => {
            setMode(mode === "login" ? "register" : "login");
            setError("");
          }}
        >
          {mode === "login"
            ? "New student? Create an account"
            : "Already registered? Sign in"}
        </button>
      </section>
    </main>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      setCheckingSession(false);
      return;
    }

    API.get("/auth/me")
      .then(({ data }) => setUser(data.user))
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setCheckingSession(false));
  }, []);

  const handleLogin = ({ token, user: signedInUser }) => {
    localStorage.setItem(TOKEN_KEY, token);
    setUser(signedInUser);
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
  };

  if (checkingSession) {
    return <main className="auth-page"><div className="empty">Checking your session…</div></main>;
  }
  if (!user) return <AuthPage onLogin={handleLogin} />;
  return <CanteenApp user={user} onLogout={logout} />;
}

function CanteenApp({ user, onLogout }) {
  const [foods, setFoods] = useState([]);
  const [cart, setCart] = useState({});
  const [tab, setTab] = useState("menu");
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [editingFoodId, setEditingFoodId] = useState(null);
  const [foodForm, setFoodForm] = useState({
    name: "",
    price: "",
    category: "Meals",
    description: "",
    image: "",
  });
  const isAdmin = user.role === "admin";
  const categories = useMemo(
    () => ["All", ...new Set(foods.map((food) => food.category || "Meals"))],
    [foods]
  );
  const visibleFoods = useMemo(() => {
    const query = search.trim().toLowerCase();
    return foods.filter((food) => {
      const matchesSearch =
        !query ||
        food.name.toLowerCase().includes(query) ||
        (food.description || "").toLowerCase().includes(query);
      const matchesCategory =
        selectedCategory === "All" || (food.category || "Meals") === selectedCategory;
      return food.available !== false && matchesSearch && matchesCategory;
    });
  }, [foods, search, selectedCategory]);

  const refreshFoods = async () => {
    setLoading(true);
    try {
      const data = await getMenu();
      setFoods(Array.isArray(data) ? data : []);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Could not load the menu. Check the backend connection."
      );
    } finally {
      setLoading(false);
    }
  };

  const refreshOrders = async () => {
    setOrdersLoading(true);
    try {
      const { data } = await API.get("/orders");
      setOrders(Array.isArray(data) ? data : []);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Could not load orders. Check the backend connection."
      );
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    refreshFoods();
    refreshOrders();
  }, []);

  useEffect(() => {
    const socket = io(socketUrl, { transports: ["websocket", "polling"] });
    const belongsToStudent = (order) =>
      isAdmin || String(order.userId) === String(user.id);

    socket.on("order:new", (order) => {
      if (isAdmin && belongsToStudent(order)) {
        setOrders((current) =>
          current.some((item) => item._id === order._id)
            ? current
            : [order, ...current]
        );
      }
    });
    socket.on("order:updated", (updatedOrder) => {
      if (!belongsToStudent(updatedOrder)) return;
      setOrders((current) =>
        current.map((order) =>
          order._id === updatedOrder._id ? updatedOrder : order
        )
      );
    });

    return () => socket.disconnect();
  }, [isAdmin, user.id]);

  const cartItems = useMemo(
    () => foods
      .filter((food) => cart[food._id])
      .map((food) => ({ ...food, quantity: cart[food._id] })),
    [foods, cart]
  );
  const itemCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const total = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const changeQuantity = (foodId, amount) => {
    setCart((current) => {
      const quantity = (current[foodId] || 0) + amount;
      const next = { ...current };
      if (quantity > 0) next[foodId] = quantity;
      else delete next[foodId];
      return next;
    });
  };

  const placeOrder = async () => {
    if (!cartItems.length) return;
    setBusy(true);
    setError("");
    try {
      const { data } = await API.post("/orders", {
        items: cartItems.map((item) => ({ foodId: item._id, quantity: item.quantity })),
      });
      setOrders((current) => [data, ...current]);
      setCart({});
      setNotice("Order placed successfully!");
      setTab("orders");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not place your order.");
    } finally {
      setBusy(false);
    }
  };

  const addFood = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const payload = { ...foodForm, price: Number(foodForm.price) };
      if (editingFoodId) {
        await API.put(`/foods/${editingFoodId}`, payload);
        setNotice("Menu item updated.");
      } else {
        await API.post("/foods", payload);
        setNotice("Menu item added.");
      }
      setFoodForm({ name: "", price: "", category: "Meals", description: "", image: "" });
      setEditingFoodId(null);
      await refreshFoods();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not add menu item.");
    } finally {
      setBusy(false);
    }
  };

  const changeAvailability = async (food) => {
    try {
      const { data } = await API.put(`/foods/${food._id}`, { available: !food.available });
      setFoods((current) => current.map((item) => item._id === data._id ? data : item));
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not update menu item.");
    }
  };

  const deleteFood = async (food) => {
    if (!window.confirm(`Delete ${food.name} from the menu?`)) return;
    try {
      await API.delete(`/foods/${food._id}`);
      setFoods((current) => current.filter((item) => item._id !== food._id));
      setNotice("Menu item deleted.");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not delete menu item.");
    }
  };

  const startEditingFood = (food) => {
    setEditingFoodId(food._id);
    setFoodForm({
      name: food.name,
      price: String(food.price),
      category: food.category || "Meals",
      description: food.description || "",
      image: food.image || "",
    });
    setTab("admin");
  };

  const updateOrderStatus = async (orderId, status) => {
    try {
      const { data } = await API.patch(`/orders/${orderId}/status`, { status });
      setOrders((current) => current.map((order) => order._id === data._id ? data : order));
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not update order status.");
    }
  };

  const renderOrders = () => orders.length ? orders.map((order) => {
    const displayStatus = order.status === "Collected" ? "Completed" : order.status;
    return (
    <article className="order-card" key={order._id}>
      <div className="order-top">
        <div>
          <b>Order #{order._id.slice(-6).toUpperCase()}</b>
          <small>{order.studentName} · {new Date(order.createdAt).toLocaleString()}</small>
        </div>
        {isAdmin ? (
          <select
            aria-label={`Status for order ${order._id}`}
            value={displayStatus}
            onChange={(event) => updateOrderStatus(order._id, event.target.value)}
          >
            {STATUSES.map((status) => <option key={status}>{status}</option>)}
          </select>
        ) : (
          <span className={`status ${(displayStatus || "Placed").toLowerCase().replace(/\s+/g, "-")}`}>
            {displayStatus || "Placed"}
          </span>
        )}
      </div>
      <p>{order.items.map((item) => `${item.name} × ${item.quantity}`).join(" · ")}</p>
      <strong>{money.format(order.totalAmount)}</strong>
    </article>
  );
  }) : <div className="empty">No orders yet.</div>;

  const renderCart = () => (
    <section className="panel cart-panel">
      <div className="cart-heading">
        <div><p className="eyebrow">YOUR SELECTION</p><h2>Your cart <span>{itemCount}</span></h2></div>
        <span aria-hidden="true">🛒</span>
      </div>
      {cartItems.length ? (
        <>
          <div className="cart-items">
            {cartItems.map((item) => (
              <div className="cart-row" key={item._id}>
                <div><b>{item.name}</b><small>{money.format(item.price)} each</small></div>
                <div className="qty">
                  <button onClick={() => changeQuantity(item._id, -1)} aria-label="Remove one">−</button>
                  <span>{item.quantity}</span>
                  <button onClick={() => changeQuantity(item._id, 1)} aria-label="Add one">+</button>
                </div>
                <strong>{money.format(item.price * item.quantity)}</strong>
              </div>
            ))}
          </div>
          <div className="total"><span>Total</span><b>{money.format(total)}</b></div>
          <p className="checkout-user">Ordering as <b>{user.name}</b></p>
          <button className="primary checkout-button" disabled={busy} onClick={placeOrder}>
            {busy ? "Placing order…" : `Place order · ${money.format(total)}`}
          </button>
        </>
      ) : <div className="cart-empty"><span aria-hidden="true">🥡</span><b>Your cart is waiting</b><small>Add an item from the menu to get started.</small></div>}
    </section>
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">🍽️</div>
          <div><b>Campus Canteen</b><small>Fresh food, right on campus</small></div>
        </div>
        <div className="account">
          <span>{user.name} <b className="role-badge">{isAdmin ? "ADMIN" : "STUDENT"}</b></span>
          <button className="subtle" onClick={onLogout}>Sign out</button>
        </div>
      </header>

      <main className="layout">
        <section className="intro">
          <div>
            <p className="eyebrow">WELCOME BACK, {user.name.toUpperCase()}</p>
            <h1>Good food.<br /><em>No waiting in line.</em></h1>
            <p>Choose your favourites, place an order, and track its progress.</p>
          </div>
          <div className="hero-art" aria-hidden="true">🍱</div>
        </section>

        <nav className="tabs" aria-label="Canteen sections">
          <button className={tab === "menu" ? "active" : ""} onClick={() => setTab("menu")}>🍴 Menu</button>
          {!isAdmin && <button className={tab === "cart" ? "active" : ""} onClick={() => setTab("cart")}>🛒 Cart ({itemCount})</button>}
          <button className={tab === "orders" ? "active" : ""} onClick={() => setTab("orders")}>🧾 Orders</button>
          {isAdmin && <button className={tab === "admin" ? "active" : ""} onClick={() => setTab("admin")}>🛡 Admin</button>}
        </nav>

        {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss">×</button></div>}
        {error && <div className="error-message" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss">×</button></div>}

        {tab === "menu" && (
          <section>
            <div className="section-head">
              <div><p className="eyebrow">MADE FRESH TODAY</p><h2>Today&apos;s menu</h2></div>
              <button className="subtle" onClick={refreshFoods}>↻ Refresh</button>
            </div>
            <div className="menu-tools">
              <input
                type="search"
                placeholder="Search food by name…"
                aria-label="Search food"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <select
                aria-label="Filter menu by category"
                value={selectedCategory}
                onChange={(event) => setSelectedCategory(event.target.value)}
              >
                {categories.map((category) => <option key={category}>{category}</option>)}
              </select>
            </div>
            {loading ? <div className="empty">Loading the menu…</div> : (
              <div className="food-grid">
                {visibleFoods.map((food) => (
                  <article className="food-card" key={food._id}>
                    <div className="food-image">
                      {food.image ? <img src={food.image} alt={food.name} /> : <span aria-hidden="true">🍛</span>}
                    </div>
                    <div className="food-info">
                      <span className="category">{food.category || "Meals"}</span>
                      <h3>{food.name}</h3>
                      <p>{food.description || "Freshly prepared at our campus canteen."}</p>
                      <div className="food-bottom">
                        <b>{money.format(food.price)}</b>
                        {!isAdmin && (cart[food._id] ? (
                          <div className="qty">
                            <button onClick={() => changeQuantity(food._id, -1)} aria-label="Remove one">−</button>
                            <span>{cart[food._id]}</span>
                            <button onClick={() => changeQuantity(food._id, 1)} aria-label="Add one">+</button>
                          </div>
                        ) : <button className="add-btn" onClick={() => changeQuantity(food._id, 1)}>+ Add</button>)}
                      </div>
                    </div>
                  </article>
                ))}
                {!visibleFoods.length && (
                  <div className="empty">
                    {error && !foods.length
                      ? "Menu could not be loaded. Check the backend connection and try Refresh."
                      : search || selectedCategory !== "All"
                        ? "No menu items match your search. Try another name or category."
                        : "No menu items are available right now. Please check back soon."}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {tab === "cart" && !isAdmin && renderCart()}
        {tab === "orders" && (
          <section>
            <div className="section-head">
              <div><p className="eyebrow">{isAdmin ? "MANAGE CANTEEN ORDERS" : "ORDER TRACKING"}</p><h2>{isAdmin ? "All orders" : "Your orders"}</h2></div>
              <button className="subtle" onClick={refreshOrders}>↻ Refresh</button>
            </div>
            {ordersLoading
              ? <div className="empty">Loading orders…</div>
              : orders.length
                ? renderOrders()
                : <div className="empty">{error ? "Orders could not be loaded. Check the backend connection and try Refresh." : "No orders yet."}</div>}
          </section>
        )}
        {tab === "admin" && isAdmin && (
          <section className="admin-page">
            <div className="section-head"><div><p className="eyebrow">ADMINISTRATION</p><h2>Dashboard overview</h2></div></div>
            <div className="dashboard-stats">
              <article><span>Menu items</span><strong>{foods.length}</strong></article>
              <article><span>Available now</span><strong>{foods.filter((food) => food.available !== false).length}</strong></article>
              <article><span>Total orders</span><strong>{orders.length}</strong></article>
              <article><span>Awaiting action</span><strong>{orders.filter((order) => ["Placed", "Accepted", "Preparing"].includes(order.status)).length}</strong></article>
            </div>
            <div className="section-head admin-menu-title"><div><p className="eyebrow">MENU INVENTORY</p><h2>Manage food items</h2></div></div>
            <form className="admin-form" onSubmit={addFood}>
              <input required maxLength={100} placeholder="Food name" value={foodForm.name} onChange={(event) => setFoodForm({ ...foodForm, name: event.target.value })} />
              <input required type="number" min="0" step="0.01" placeholder="Price (₹)" value={foodForm.price} onChange={(event) => setFoodForm({ ...foodForm, price: event.target.value })} />
              <input placeholder="Category" value={foodForm.category} onChange={(event) => setFoodForm({ ...foodForm, category: event.target.value })} />
              <input placeholder="Image URL (optional)" value={foodForm.image} onChange={(event) => setFoodForm({ ...foodForm, image: event.target.value })} />
              <textarea placeholder="Description (optional)" value={foodForm.description} onChange={(event) => setFoodForm({ ...foodForm, description: event.target.value })} />
              <button className="primary" disabled={busy}>{busy ? "Saving…" : editingFoodId ? "Save changes" : "Add menu item"}</button>
              {editingFoodId && <button className="subtle cancel-edit" type="button" onClick={() => {
                setEditingFoodId(null);
                setFoodForm({ name: "", price: "", category: "Meals", description: "", image: "" });
              }}>Cancel edit</button>}
            </form>
            <h3 className="subheading">Current menu</h3>
            {foods.map((food) => (
              <div className="admin-row" key={food._id}>
                <div><b>{food.name}</b><small>{money.format(food.price)} · {food.available ? "Available" : "Unavailable"}</small></div>
                <button className="subtle" onClick={() => changeAvailability(food)}>{food.available ? "Mark unavailable" : "Make available"}</button>
                <button className="subtle" onClick={() => startEditingFood(food)}>Edit</button>
                <button className="danger" onClick={() => deleteFood(food)}>Delete</button>
              </div>
            ))}
          </section>
        )}
      </main>
      <footer>College Canteen System · Made for campus life</footer>
    </div>
  );
}

export default App;
