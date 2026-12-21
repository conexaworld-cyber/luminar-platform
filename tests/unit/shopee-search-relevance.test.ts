import {describe,expect,it} from "vitest";
import {isRelevantShopeeOffer} from "@/lib/affiliate/shopee-search-relevance";
describe("Shopee search relevance",()=>{
  it.each([
    ["teclado","O Casamento de Zé Teclado com Maria Escola","c.a livros",false],
    ["teclado","Teclado mecânico USB RGB","Loja",true],
    ["teclado","Tablet 10.1 HD + Teclado Bluetooth Capa","Loja",false],
    ["teclado","Chaveiro Teclado Clicker LED","Loja",false],
    ["teclado","Teclado e mouse para tablet","Loja",true],
    ["tablet teclado","Tablet HD + Teclado Bluetooth","Loja",true],
    ["ventilador","Ventilador de carro 12V24V Van","Loja",false],
    ["ventilador carro","Ventilador de carro 12V24V","Loja",true],
    ["teclados","Teclado para computador","Loja",true],
    ["ventilador","Motor Ventilador Ar Interno Ka Se 2015 a 2018","Auto Peças Painel",false],
    ["ventilador","Ventilador de mesa 40 cm","Loja",true],
    ["ventilador","Cílios Fácil Ventilador Extensões Volume Pré-Fabricado","Loja",false],
    ["ventilador","Ventiladores de coluna","Loja",true],
    ["motor ventilador","Motor ventilador 40cm","Loja",true],
    ["caixa de som","Caixa de som bluetooth","Loja",true],
    ["caixa de som","Adaptador Bluetooth USB Receptor de Áudio para Caixa de Som","Loja",false],
    ["adaptador caixa de som","Adaptador Bluetooth USB para Caixa de Som","Loja",true],
    ["caixa de som","Caixa organizadora","Loja",false],
    ["cadeira de escritorio","Cadeira de Escritório ergonômica","Loja",true],
    ["teclado","Kit De Escova De Limpeza De Teclado 8 Em 1","Loja",false],
    ["teclado","Adaptador USB tipo C para mouses e teclados","Loja",false],
    ["teclado","Aspirador de Pó Portátil para carro e teclado","Loja",false],
    ["teclado","Hub Cabo USB 3.0 para notebook e teclado","Loja",false],
    ["teclado","Kit Teclado Mouse Gamer RGB Hub USB","Loja",true],
    ["escova teclado","Escova de limpeza de teclado","Loja",true],
    ["teclado","Mouse gamer","Loja",false]
  ] as const)("checks %s / %s", (keyword,name,shop,expected)=>{
    expect(isRelevantShopeeOffer(keyword,name,shop)).toBe(expected);
  });
});
