import { Button } from '@/components/ui/button'

export function App() {
  return (
    <main className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-6">
      <div className="max-w-md w-full space-y-4 text-center">
        <h1 className="text-3xl font-bold tracking-tight">
          Subscription Billing
        </h1>
        <p className="text-muted-foreground">
          Monorepo scaffold ready: Express + Prisma (PostgreSQL) + React + Tailwind + shadcn/ui.
        </p>
        <Button>Get Started</Button>
      </div>
    </main>
  )
}

export default App
