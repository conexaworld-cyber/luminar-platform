const hubs = [
  {
    name: "Luminar Seller",
    description: "Inteligência de mercado, produtos, concorrência e rentabilidade para vendedores.",
    status: "Em construção"
  },
  {
    name: "Luminar Afiliado",
    description: "Descoberta de oportunidades, comissões, links e criação de conteúdo.",
    status: "Em construção"
  }
];

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-6 py-10 md:px-10">
      <header className="flex items-center justify-between border-b border-neutral-200 pb-6">
        <a href="/" className="text-2xl font-semibold tracking-tight">luminar<span className="text-violet-600">.</span></a>
        <span className="rounded-full border border-neutral-200 px-3 py-1 text-xs text-neutral-500">Plataforma em construção</span>
      </header>

      <section className="py-20 md:py-28">
        <p className="mb-4 text-sm font-medium uppercase tracking-[0.18em] text-violet-700">Inteligência multimarketplace</p>
        <h1 className="max-w-3xl text-4xl font-semibold tracking-tight md:text-6xl">
          Mais clareza para encontrar oportunidades e crescer.
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-8 text-neutral-600">
          Uma plataforma. Dois ambientes especializados. Inteligência comercial para vendedores e afiliados.
        </p>
      </section>

      <section className="grid gap-4 md:grid-cols-2" aria-label="Hubs Luminar">
        {hubs.map((hub) => (
          <article key={hub.name} className="rounded-2xl border border-neutral-200 bg-white p-7 shadow-sm">
            <div className="mb-8 flex items-center justify-between">
              <span className="text-sm text-neutral-500">Luminar</span>
              <span className="rounded-full bg-neutral-100 px-3 py-1 text-xs text-neutral-600">{hub.status}</span>
            </div>
            <h2 className="text-2xl font-semibold">{hub.name}</h2>
            <p className="mt-3 leading-7 text-neutral-600">{hub.description}</p>
          </article>
        ))}
      </section>

      <footer className="mt-auto pt-20 text-sm text-neutral-400">
        © {new Date().getFullYear()} Luminar. Uma experiência em evolução.
      </footer>
    </main>
  );
}