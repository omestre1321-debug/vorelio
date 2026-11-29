import{describe,expect,it}from'vitest';
import{slugify}from'../src/services/servers';
import{PAGE_SIZE}from'../src/services/chat';

describe('fundação do Vorelio',()=>{
  it('cria slugs legíveis para nomes de canais em português',()=>{expect(slugify('  Café & conversa  ')).toBe('cafe-conversa');expect(slugify('Área de projetos')).toBe('area-de-projetos');expect(slugify('___')).toBe('novo-canal');});
  it('limita o tamanho de nome de canal ao limite das regras',()=>{expect(slugify('a'.repeat(90))).toHaveLength(48);});
  it('usa páginas de histórico do tamanho previsto para Firestore',()=>{expect(PAGE_SIZE).toBe(50);});
});
