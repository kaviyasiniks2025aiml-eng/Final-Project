import Food from "../models/Food.js";
import Order from "../models/Order.js";

export async function createOrder(req, res) {
  try {
    const { studentName, studentEmail = "", items } = req.body;
    if (!studentName || !Array.isArray(items) || items.length === 0)
      return res.status(400).json({ message: "studentName and non-empty items are required" });

    const orderItems = [];
    for (const item of items) {
      const food = await Food.findById(item.foodId);
      if (!food || !food.available) return res.status(400).json({ message: `Food unavailable: ${item.foodId}` });
      const quantity = Number(item.quantity);
      if (!Number.isInteger(quantity) || quantity < 1) return res.status(400).json({ message: "Invalid quantity" });
      orderItems.push({ foodId: food._id, name: food.name, price: food.price, quantity });
    }
    const totalAmount = orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const order = await Order.create({ studentName, studentEmail, items: orderItems, totalAmount });
    req.app.get("io").emit("order:new", order);
    res.status(201).json(order);
  } catch (error) { res.status(500).json({ message: error.message }); }
}

export async function getOrders(req, res) {
  try {
    const orders = await Order.find().sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) { res.status(500).json({ message: error.message }); }
}

export async function updateOrderStatus(req, res) {
  try {
    const allowed = ["Placed", "Preparing", "Ready", "Collected", "Cancelled"];
    if (!allowed.includes(req.body.status)) return res.status(400).json({ message: "Invalid status" });
    const order = await Order.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true, runValidators: true });
    if (!order) return res.status(404).json({ message: "Order not found" });
    req.app.get("io").emit("order:updated", order);
    res.json(order);
  } catch (error) { res.status(500).json({ message: error.message }); }
}