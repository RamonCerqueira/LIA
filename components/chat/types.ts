import { BarChart3, Wallet, Users, Boxes, TrendingUp, FileSpreadsheet } from "lucide-react";

export interface SugestaoItem {
  icon: typeof BarChart3;
  title: string;
  sub: string;
  q: string;
}

export const SUGESTOES: SugestaoItem[] = [
  {
    icon: FileSpreadsheet,
    title: "Carteira de clientes",
    sub: "CodCli, entrega, última compra e telefone",
    q: "Relatório de clientes com endereço de entrega, última compra e telefone",
  },
  { icon: BarChart3, title: "DRE do exercício", sub: "Demonstrativo mensal consolidado", q: "Mostre o DRE" },
  { icon: TrendingUp, title: "Vendas por mês", sub: "Faturamento, pedidos e ticket médio", q: "Vendas por mês em 2026" },
  { icon: Users, title: "Ranking de clientes", sub: "Top 10 maiores compradores", q: "Quais são os maiores clientes em 2026?" },
  { icon: Boxes, title: "Produtos líderes", sub: "Mais vendidos por receita", q: "Produtos mais vendidos em 2026" },
  { icon: Wallet, title: "Fluxo de caixa", sub: "Entradas e saídas do período", q: "Entradas e saídas do caixa em dezembro de 2026" },
];
