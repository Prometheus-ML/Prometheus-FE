import MemberOnly from '@/src/components/MemberOnly';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <MemberOnly>{children}</MemberOnly>;
}
