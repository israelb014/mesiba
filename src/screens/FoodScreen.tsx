import { useState } from 'react';
import { ChevronIcon, PlusIcon, StarIcon, TrashIcon } from '../components/Icons';
import { Header, dateLabel } from '../components/ui';
import { addDays, dayKey } from '../lib/dates';
import { drinkByRules } from '../lib/fluids';
import { MEALS, MEAL_LABEL, type DayKey, type Meal } from '../lib/types';
import { useStore } from '../store';
import { gramsOfMemo } from './FoodFlow';

const fmt = (n: number) => n.toLocaleString('he-IL');
const round1 = (n: number) => Math.round(n * 10) / 10;

/** הארוחה שמתאימה לשעה הנוכחית */
export function mealNow(d = new Date()): Meal {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h < 11) return 'breakfast';
  if (h < 16) return 'lunch';
  if (h >= 18 && h < 22) return 'dinner';
  return 'snack';
}

export function FoodScreen({ onBack, onAdd, toast }: { onBack: () => void; onAdd: (date: DayKey, meal: Meal) => void; toast: (t: string) => void }) {
  const { data, actions } = useStore();
  const today = dayKey(new Date());
  const [date, setDate] = useState(today);
  const foods = data.foods.filter((f) => f.date === date);
  const kcal = Math.round(foods.reduce((s, f) => s + f.kcal, 0));
  const protein = round1(foods.reduce((s, f) => s + f.protein, 0));
  const memos = Object.values(data.foodMemory);
  const quick = [...memos.filter((m) => m.fav).sort((a, b) => b.last - a.last), ...memos.filter((m) => !m.fav).sort((a, b) => b.last - a.last)].slice(0, 8);

  return (
    <div className="screen">
      <Header title="אוכל" onBack={onBack} />
      <main className="page food-page">
        <div className="day-nav">
          <button className="icon-btn" aria-label="יום קודם" onClick={() => setDate(addDays(date, -1))}>
            <ChevronIcon size={22} style={{ transform: 'scaleX(-1)' }} />
          </button>
          <strong id="food-date">{dateLabel(date)}</strong>
          <button className="icon-btn" aria-label="יום הבא" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>
            <ChevronIcon size={22} />
          </button>
        </div>

        <div className="stats two">
          <div className="card stat">
            <span>קלוריות</span>
            <strong id="food-kcal">{fmt(kcal)}</strong>
          </div>
          <div className="card stat">
            <span>חלבון (ג')</span>
            <strong id="food-protein">{fmt(protein)}</strong>
          </div>
        </div>

        {quick.length > 0 && (
          <div className="quick-strip" aria-label="הוספה מהירה">
            {quick.map((m) => (
              <button
                key={m.food.key}
                className="chip-btn quick-chip"
                onClick={async () => {
                  const meal = mealNow();
                  await actions.addFood({
                    food: m.food,
                    date,
                    meal,
                    amount: m.amount,
                    unit: m.unit,
                    grams: gramsOfMemo(m),
                    fluid: typeof m.fluid === 'boolean' && m.fluid !== drinkByRules(m.food.name, m.unit) ? m.fluid : undefined,
                  });
                  toast(`${m.food.name} נוסף ל${MEAL_LABEL[meal]}`);
                }}
              >
                {m.fav && <StarIcon size={13} className="fav-on" />}
                {m.food.name}
                <PlusIcon size={15} />
              </button>
            ))}
          </div>
        )}

        {MEALS.map((meal) => {
          const items = foods.filter((f) => f.meal === meal);
          return (
            <section key={meal} className="card meal" id={`meal-${meal}`}>
              <div className="meal-head">
                <h2>{MEAL_LABEL[meal]}</h2>
                {items.length > 0 && <span className="meal-sum">{fmt(Math.round(items.reduce((s, f) => s + f.kcal, 0)))} קק"ל</span>}
                <button id={`meal-add-${meal}`} className="mini-add" aria-label={`הוספה ל${MEAL_LABEL[meal]}`} onClick={() => onAdd(date, meal)}>
                  <PlusIcon size={20} />
                </button>
              </div>
              {items.map((f) => {
                const memo = f.key ? data.foodMemory[f.key] : undefined;
                return (
                  <div key={f.id} className="meal-item">
                    <div className="meal-txt">
                      <b>{f.name}</b>
                      <small>
                        {fmt(f.amount)} {f.unit} · {fmt(f.kcal)} קק"ל · {fmt(f.protein)} ג' חלבון
                      </small>
                    </div>
                    {memo && (
                      <button className={`item-btn${memo.fav ? ' gold' : ''}`} aria-pressed={!!memo.fav} aria-label={memo.fav ? `הסרת ${f.name} מהמועדפים` : `הוספת ${f.name} למועדפים`} onClick={() => actions.toggleFav(f.key!)}>
                        <StarIcon size={19} fill={memo.fav ? 'currentColor' : 'none'} />
                      </button>
                    )}
                    <button className="item-btn food-del" aria-label={`מחיקת ${f.name}`} onClick={() => actions.removeFood(f.id!)}>
                      <TrashIcon size={19} />
                    </button>
                  </div>
                );
              })}
            </section>
          );
        })}
      </main>
    </div>
  );
}
