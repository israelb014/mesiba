import { useEffect, useMemo, useRef, useState } from 'react';
import { PlusIcon, ScanIcon, SearchIcon, StarIcon } from '../components/Icons';
import { Sheet, Toggle } from '../components/ui';
import { useBack } from '../lib/back';
import { drinkByRules } from '../lib/fluids';
import {
  LOOKUP_MESSAGES,
  calcFood,
  fromCustom,
  loadFoodDb,
  lookupBarcode,
  offToCustom,
  searchFoods,
  searchOff,
  unitsOf,
  type PartialProduct,
} from '../lib/foods';
import { scanBarcode } from '../lib/native';
import { MEALS, MEAL_LABEL, type DayKey, type Food, type FoodMemo, type Meal } from '../lib/types';
import { useStore } from '../store';

type Step =
  | { t: 'search' }
  | { t: 'amount'; food: Food; source?: string }
  | { t: 'product'; partial: Partial<PartialProduct>; message: string }
  | { t: 'barcode'; message: string };

const parseNum = (v: string): number | null => {
  const n = parseFloat(v.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const fmt = (n: number) => n.toLocaleString('he-IL');

/** גרמים לפי כמות ויחידה שנזכרו למאכל */
export function gramsOfMemo(m: FoodMemo): number {
  const u = unitsOf(m.food).find((x) => x.l === m.unit);
  return m.amount * (u?.g ?? 1);
}

/** כל מסלול ההוספה: חיפוש → כמות, סריקת ברקוד, והוספת מוצר ידני */
export function FoodFlow({ date, meal: meal0, onClose, toast }: { date: DayKey; meal: Meal; onClose: () => void; toast: (t: string) => void }) {
  const { data, actions } = useStore();
  const [step, setStep] = useState<Step>({ t: 'search' });
  const [meal, setMeal] = useState<Meal>(meal0);
  useBack(() => (step.t === 'search' ? onClose() : setStep({ t: 'search' })));

  const add = async (food: Food, amount: number, unit: string, grams: number, name: string, fluid: boolean, source?: string) => {
    const rule = drinkByRules(name, unit);
    await actions.addFood({ food, date, meal, amount, unit, grams, name, source, fluid: fluid !== rule ? fluid : undefined });
    toast(`${name} נוסף`);
    onClose();
  };

  const lookup = async (code: string) => {
    toast('מחפשת מוצר…');
    void actions.countMeta('barcodeScans');
    const r = await lookupBarcode(code, data.customFoods);
    if ('own' in r) setStep({ t: 'amount', food: fromCustom(r.own), source: 'barcode' });
    else if ('found' in r) setStep({ t: 'amount', food: fromCustom(await actions.saveCustomFood(r.found)), source: 'barcode' });
    else setStep({ t: 'product', partial: r.partial, message: LOOKUP_MESSAGES[r.reason] });
  };

  const scan = async () => {
    const r = await scanBarcode();
    if (r.code) return lookup(r.code);
    setStep({
      t: 'barcode',
      message: r.denied
        ? 'אין הרשאה למצלמה. אפשר להקליד את הספרות שמתחת לברקוד.'
        : 'לא נסרק ברקוד. אפשר להקליד את הספרות שמתחת לברקוד.',
    });
  };

  return (
    <>
      <SearchSheet
        meal={meal}
        hidden={step.t !== 'search'}
        onClose={onClose}
        onPick={(food) => setStep({ t: 'amount', food })}
        onQuick={(m) => add(m.food, m.amount, m.unit, gramsOfMemo(m), m.food.name, m.fluid ?? (m.food.drink || drinkByRules(m.food.name, m.unit)))}
        onScan={scan}
        onManual={() => setStep({ t: 'product', partial: {}, message: '' })}
      />
      {step.t === 'amount' && (
        <AmountSheet
          food={step.food}
          meal={meal}
          setMeal={setMeal}
          onClose={() => setStep({ t: 'search' })}
          onAdd={(amount, unit, grams, name, fluid) => add(step.food, amount, unit, grams, name, fluid, step.source)}
        />
      )}
      {step.t === 'product' && (
        <ProductSheet
          partial={step.partial}
          message={step.message}
          onClose={() => setStep({ t: 'search' })}
          onSave={async (p, amount) => {
            const saved = await actions.saveCustomFood(p);
            await add(fromCustom(saved), amount, 'גרם', amount, saved.name, drinkByRules(saved.name, 'גרם'), p.barcode ? 'barcode' : 'custom');
          }}
        />
      )}
      {step.t === 'barcode' && <BarcodeSheet message={step.message} onClose={() => setStep({ t: 'search' })} onCode={lookup} />}
    </>
  );
}

function SearchSheet({
  meal,
  hidden,
  onClose,
  onPick,
  onQuick,
  onScan,
  onManual,
}: {
  meal: Meal;
  hidden: boolean;
  onClose: () => void;
  onPick: (f: Food) => void;
  onQuick: (m: FoodMemo) => void;
  onScan: () => void;
  onManual: () => void;
}) {
  const { data, actions } = useStore();
  const [q, setQ] = useState('');
  const [db, setDb] = useState<Awaited<ReturnType<typeof loadFoodDb>> | null>(null);
  const [dbError, setDbError] = useState(false);
  const [off, setOff] = useState<Food[]>([]);
  const [tab, setTab] = useState<'recent' | 'fav'>('recent');
  const seq = useRef(0);

  useEffect(() => {
    loadFoodDb().then(setDb, () => setDbError(true));
  }, []);

  const res = useMemo(
    () => (db ? searchFoods(db, q, data.customFoods, data.foodMemory) : { own: [], db: [] }),
    [db, q, data.customFoods, data.foodMemory],
  );

  // חיפוש ברשת ב-Open Food Facts, אחרי הפסקה קצרה בהקלדה. בלי רשת — פשוט לא מוצג.
  useEffect(() => {
    setOff([]);
    const text = q.trim();
    if (text.length < 3) return;
    const mine = ++seq.current;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      searchOff(text, ctrl.signal)
        .then((list) => mine === seq.current && setOff(list.slice(0, 12)))
        .catch(() => {});
    }, 700);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q]);

  const memos = Object.values(data.foodMemory);
  const list = (tab === 'fav' ? memos.filter((m) => m.fav) : memos).sort((a, b) => b.last - a.last).slice(0, 30);
  const pickOff = async (f: Food) => {
    const existing = f.barcode ? data.customFoods.find((c) => c.barcode === f.barcode) : null;
    onPick(fromCustom(existing ?? (await actions.saveCustomFood(offToCustom(f)))));
  };

  const row = (f: Food, onClick: () => void, extra?: string) => (
    <li key={f.key}>
      <button className="food-row" onClick={onClick}>
        <span className="food-name">{f.name}</span>
        <span className="food-meta">
          {extra ?? `${fmt(f.kcal100)} קק"ל · ${fmt(f.protein100)} ג' חלבון ל-100 ג'`}
        </span>
      </button>
    </li>
  );

  return (
    <div style={hidden ? { display: 'none' } : undefined}>
      <Sheet title={`הוספה ל${MEAL_LABEL[meal]}`} onClose={onClose}>
        <div className="sheet-body food-search">
          <label className="search-box">
            <SearchIcon size={20} />
            <input id="food-search" type="search" aria-label="חיפוש מאכל" placeholder="חיפוש מאכל או משקה" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" enterKeyHint="search" />
          </label>
          <div className="set-btns">
            <button id="food-scan" className="btn btn-ghost" onClick={onScan}>
              <ScanIcon size={20} />
              סריקת ברקוד
            </button>
            <button id="food-manual" className="btn btn-ghost" onClick={onManual}>
              <PlusIcon size={20} />
              פריט ידני
            </button>
          </div>

          {q.trim() === '' ? (
            <>
              <div className="tabs" role="tablist">
                <button id="food-tab-recent" role="tab" aria-selected={tab === 'recent'} className={tab === 'recent' ? 'on' : ''} onClick={() => setTab('recent')}>
                  אחרונים
                </button>
                <button id="food-tab-fav" role="tab" aria-selected={tab === 'fav'} className={tab === 'fav' ? 'on' : ''} onClick={() => setTab('fav')}>
                  מועדפים
                </button>
              </div>
              {list.length === 0 && <p className="empty">{tab === 'fav' ? 'כוכב ליד פריט ביומן הופך אותו למועדף.' : 'מה שתוסיפי יופיע כאן להוספה מהירה.'}</p>}
              <ul className="food-list">
                {list.map((m) => (
                  <li key={m.food.key} className="food-quick">
                    <button className="food-row" onClick={() => onPick(m.food)}>
                      <span className="food-name">
                        {m.fav && <StarIcon size={14} className="fav-on" />} {m.food.name}
                      </span>
                      <span className="food-meta">
                        {fmt(m.amount)} {m.unit} · {fmt(calcFood(m.food, gramsOfMemo(m)).kcal)} קק"ל
                      </span>
                    </button>
                    <button className="mini-add" onClick={() => onQuick(m)} aria-label={`הוספה מהירה: ${m.food.name}`}>
                      <PlusIcon size={20} />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              {dbError && <p className="empty">המאגר לא נטען. אפשר להוסיף פריט ידני.</p>}
              {res.own.length > 0 && <h3 className="food-h">המוצרים שלי</h3>}
              <ul className="food-list">{res.own.map((f) => row(f, () => onPick(f)))}</ul>
              {res.db.length > 0 && <h3 className="food-h">מהמאגר</h3>}
              <ul className="food-list" id="food-results">
                {res.db.map((f) => row(f, () => onPick(f)))}
              </ul>
              {off.length > 0 && <h3 className="food-h">Open Food Facts</h3>}
              <ul className="food-list">{off.map((f) => row(f, () => void pickOff(f), f.brand ? `${f.brand} · ${fmt(f.kcal100)} קק"ל ל-100 ג'` : undefined))}</ul>
              {db && !res.own.length && !res.db.length && !off.length && (
                <p className="empty">
                  לא נמצא.{' '}
                  <button className="link" onClick={onManual}>
                    להוסיף פריט ידני
                  </button>
                </p>
              )}
            </>
          )}
        </div>
      </Sheet>
    </div>
  );
}

function AmountSheet({
  food,
  meal,
  setMeal,
  onClose,
  onAdd,
}: {
  food: Food;
  meal: Meal;
  setMeal: (m: Meal) => void;
  onClose: () => void;
  onAdd: (amount: number, unit: string, grams: number, name: string, fluid: boolean) => Promise<void>;
}) {
  const { data } = useStore();
  const units = unitsOf(food);
  const mem = data.foodMemory[food.key];
  const startIdx = Math.max(0, mem ? units.findIndex((u) => u.l === mem.unit) : 0);
  const [unitIdx, setUnitIdx] = useState(startIdx);
  const [text, setText] = useState(String(mem && units[startIdx].l === mem.unit ? mem.amount : startIdx === 0 ? 100 : 1));
  const preset = (idx: number) => (typeof mem?.fluid === 'boolean' ? mem.fluid : !!food.drink || drinkByRules(food.name, units[idx].l));
  const [fluid, setFluid] = useState(preset(startIdx));
  const touched = useRef(false);
  const [busy, setBusy] = useState(false);
  const amount = parseNum(text);
  const grams = amount != null && amount > 0 ? amount * units[unitIdx].g : 0;
  const c = calcFood(food, grams);

  const pickUnit = (i: number) => {
    // מעבר יחידה: גרם שומר על המשקל הנוכחי, יחידה אחרת מתחילה ב-1
    setText(i === 0 ? String(Math.round(grams) || 100) : '1');
    setUnitIdx(i);
    if (!touched.current) setFluid(preset(i));
  };

  return (
    <Sheet title={food.name} onClose={onClose}>
      <div className="sheet-body">
        <p className="set-note center">
          ל-100 ג': {fmt(food.kcal100)} קק"ל · {fmt(food.protein100)} ג' חלבון
        </p>
        <div className="amount-row">
          <input
            id="amount-in"
            className="weigh-num amount-num"
            aria-label="כמות"
            inputMode="decimal"
            value={text}
            onChange={(e) => setText(e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))}
            onFocus={(e) => e.target.select()}
          />
        </div>
        <div className="chips center" role="radiogroup" aria-label="יחידה">
          {units.map((u, i) => (
            <button key={u.l + i} role="radio" aria-checked={i === unitIdx} className={`chip-btn${i === unitIdx ? ' on' : ''}`} onClick={() => pickUnit(i)}>
              {u.l}
              {i > 0 && <i> {fmt(u.g)} ג'</i>}
            </button>
          ))}
        </div>
        <div className="calc" aria-live="polite">
          <div>
            <b id="calc-kcal">{fmt(c.kcal)}</b>
            <small>קק"ל</small>
          </div>
          <div>
            <b>{fmt(c.protein)}</b>
            <small>ג' חלבון</small>
          </div>
          <div>
            <b>{fmt(Math.round(grams))}</b>
            <small>גרם</small>
          </div>
        </div>
        <div className="seg seg4" role="radiogroup" aria-label="ארוחה">
          {MEALS.map((m) => (
            <button key={m} role="radio" aria-checked={meal === m} className={meal === m ? 'on' : ''} onClick={() => setMeal(m)}>
              {MEAL_LABEL[m]}
            </button>
          ))}
        </div>
        <div className="pill-row">
          <span className="pill-l">נחשב לנוזלים</span>
          <Toggle
            id="amount-fluid"
            label="נחשב לנוזלים"
            on={fluid}
            onChange={(v) => {
              touched.current = true;
              setFluid(v);
            }}
          />
        </div>
      </div>
      <div className="sheet-foot">
        <button
          id="sheet-save"
          className="btn btn-grad btn-xl"
          disabled={!(grams > 0) || busy}
          onClick={async () => {
            setBusy(true);
            await onAdd(amount!, units[unitIdx].l, grams, food.name, fluid);
          }}
        >
          הוספה
        </button>
      </div>
    </Sheet>
  );
}

function ProductSheet({
  partial,
  message,
  onClose,
  onSave,
}: {
  partial: Partial<PartialProduct>;
  message: string;
  onClose: () => void;
  onSave: (p: { name: string; barcode: string | null; kcal100: number; protein100: number; servingGrams: number | null }, amount: number) => Promise<void>;
}) {
  const [name, setName] = useState(partial.name ?? '');
  const [barcode, setBarcode] = useState(partial.barcode ?? '');
  const [kcal, setKcal] = useState(partial.kcal100 != null ? String(partial.kcal100) : '');
  const [protein, setProtein] = useState(partial.protein100 != null ? String(partial.protein100) : '');
  const [serving, setServing] = useState(partial.servingGrams ? String(partial.servingGrams) : '');
  const [amount, setAmount] = useState(String(partial.servingGrams || 100));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const k = parseNum(kcal);
    const p = parseNum(protein);
    const a = parseNum(amount);
    const code = barcode.replace(/\D/g, '');
    if (!name.trim()) return setError('צריך שם למוצר');
    if (k == null || k < 0 || k > 900) return setError('קלוריות ל-100 ג\' צריכות להיות בין 0 ל-900');
    if (p == null || p < 0 || p > 100) return setError('חלבון ל-100 ג\' צריך להיות בין 0 ל-100');
    if (code && !/^\d{6,14}$/.test(code)) return setError('ברקוד צריך להכיל 6 עד 14 ספרות');
    if (!(a != null && a > 0)) return setError('צריך כמות בגרמים');
    const s = parseNum(serving);
    setBusy(true);
    await onSave(
      { name: name.trim().slice(0, 60), barcode: code || null, kcal100: Math.round(k * 10) / 10, protein100: Math.round(p * 10) / 10, servingGrams: s != null && s > 0 ? s : null },
      a,
    );
  };

  const field = (id: string, label: string, value: string, set: (v: string) => void, numeric = true) => (
    <label className="field">
      <span>{label}</span>
      <input id={id} value={value} inputMode={numeric ? 'decimal' : 'text'} autoComplete="off" onChange={(e) => set(e.target.value)} />
    </label>
  );

  return (
    <Sheet title="פריט חדש" onClose={onClose}>
      <div className="sheet-body">
        {message && <p className="notice">{message}</p>}
        {field('prod-name', 'שם', name, setName, false)}
        <div className="field-grid">
          {field('prod-kcal', "קלוריות ל-100 ג'", kcal, setKcal)}
          {field('prod-protein', "חלבון ל-100 ג'", protein, setProtein)}
          {field('prod-amount', 'כמה גרם', amount, setAmount)}
          {field('prod-serving', 'גרם במנה (לא חובה)', serving, setServing)}
        </div>
        {field('prod-barcode', 'ברקוד (לא חובה)', barcode, setBarcode)}
        {error && (
          <p className="notice warn" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="sheet-foot">
        <button id="sheet-save" className="btn btn-grad btn-xl" disabled={busy} onClick={save}>
          שמירה והוספה
        </button>
      </div>
    </Sheet>
  );
}

function BarcodeSheet({ message, onClose, onCode }: { message: string; onClose: () => void; onCode: (code: string) => void }) {
  const [code, setCode] = useState('');
  const ok = /^\d{6,14}$/.test(code);
  return (
    <Sheet title="ברקוד" onClose={onClose}>
      <div className="sheet-body">
        <p className="notice">{message}</p>
        <label className="field">
          <span>מספר הברקוד</span>
          <input id="barcode-in" inputMode="numeric" maxLength={14} autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
        </label>
      </div>
      <div className="sheet-foot">
        <button id="sheet-save" className="btn btn-grad btn-xl" disabled={!ok} onClick={() => onCode(code)}>
          חיפוש מוצר
        </button>
      </div>
    </Sheet>
  );
}
