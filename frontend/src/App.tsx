export function App() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-surface px-4 text-center">
      <h1 className="text-4xl font-bold tracking-tight text-ink">
        <span className="text-primary">Fresh</span>
        <span className="text-fresh-green">Order</span>
      </h1>
      <p className="mt-3 max-w-md text-ink-secondary">
        Nền tảng đặt hàng thực phẩm sạch B2B đạt chuẩn VietGAP / GlobalGAP cho nhà hàng &amp; bếp
        ăn tại TP.HCM.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <span className="rounded-pill border border-success/40 px-3 py-1 text-sm font-medium text-success">
          Rau ăn lá
        </span>
        <span className="rounded-pill border border-fresh-carrot/40 px-3 py-1 text-sm font-medium text-fresh-carrot">
          Củ quả
        </span>
        <span className="rounded-pill border border-amber-700/30 px-3 py-1 text-sm font-medium text-amber-800">
          Nấm tươi
        </span>
        <span className="rounded-pill border border-danger/40 px-3 py-1 text-sm font-medium text-danger">
          Thịt sạch
        </span>
      </div>
    </main>
  );
}

export default App;
