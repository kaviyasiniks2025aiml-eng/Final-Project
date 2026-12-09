import Food from "../models/Food.js";

export async function getFoods(req, res) {
  try {
    const foods = await Food.find().sort({ createdAt: -1 });
    res.json(foods);
  } catch (error) { res.status(500).json({ message: error.message }); }
}

export async function createFood(req, res) {
  try {
    const { name, price, description, category, image, available } = req.body;
    if (!name || price === undefined) return res.status(400).json({ message: "name and price are required" });
    const food = await Food.create({ name, price, description, category, image, available });
    res.status(201).json(food);
  } catch (error) { res.status(400).json({ message: error.message }); }
}

export async function updateFood(req, res) {
  try {
    const food = await Food.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!food) return res.status(404).json({ message: "Food not found" });
    res.json(food);
  } catch (error) { res.status(400).json({ message: error.message }); }
}

export async function deleteFood(req, res) {
  try {
    const food = await Food.findByIdAndDelete(req.params.id);
    if (!food) return res.status(404).json({ message: "Food not found" });
    res.json({ message: "Food deleted successfully" });
  } catch (error) { res.status(500).json({ message: error.message }); }
}