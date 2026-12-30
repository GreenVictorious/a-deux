import { describe, expect, it } from 'vitest';
import { lireLienPinterest, lireReponse, liensPinterest, tailles } from '../../src/domaine/epingles.ts';

describe('Épingles Pinterest', () => {
  it('reconnaît une épingle sous toutes ses adresses, et retire ce qui suit la personne', () => {
    const url = 'https://www.pinterest.com/pin/99360735500167749/';
    for (const u of ['https://www.pinterest.com/pin/99360735500167749/', 'https://fr.pinterest.com/pin/99360735500167749/sent/?invite_code=abc&sender=42', 'https://www.pinterest.fr/pin/99360735500167749', 'https://www.pinterest.co.uk/pin/table-de-noel--99360735500167749/', 'https://pinterest.com/amp/pin/99360735500167749/']) expect(lireLienPinterest(u)).toEqual({ genre: 'epingle', id: '99360735500167749', url });
    expect(lireLienPinterest('https://pin.it/3AbC_d-9?utm=1')).toEqual({ genre: 'court', url: 'https://pin.it/3AbC_d-9' });
    expect(lireLienPinterest('https://fr.pinterest.com/rebecca/mariage-de-noel/')).toEqual({ genre: 'tableau', url: 'https://www.pinterest.com/rebecca/mariage-de-noel/', nom: 'mariage de noel' });
  });
  it('ne se laisse pas prendre par une adresse qui lui ressemble', () => {
    for (const u of ['https://pinterest.com.exemple.fr/pin/99360735500167749/', 'https://exemple.fr/pinterest.com/pin/99360735500167749/', 'https://faux-pinterest.com/pin/99360735500167749/', 'https://pinterest.evil/pin/99360735500167749/', 'javascript:alert(1)//pinterest.com/pin/99360735500167749', 'https://www.pinterest.fr/', 'https://www.pinterest.fr/search/pins/', 'https://pin.it/', '', null]) expect(lireLienPinterest(u), String(u)).toBeNull();
  });
  it('trouve les liens au milieu du texte partagé par un téléphone, sans doublon', () => {
    expect(liensPinterest('Regarde ce que j’ai trouvé ! https://pin.it/3AbCd9.\nhttps://www.pinterest.fr/pin/99360735500167749/ (https://fr.pinterest.com/pin/99360735500167749/)\nhttps://exemple.fr/').map((l) => l.url)).toEqual(['https://pin.it/3AbCd9', 'https://www.pinterest.com/pin/99360735500167749/']);
  });
  it('ne garde d’une réponse que du texte borné et une image de chez Pinterest', () => {
    expect(lireReponse('1234567', { title: '  Table \n de fête ', author_name: ' Une fleuriste ', thumbnail_url: 'https://i.pinimg.com/236x/a/b/c.jpg', thumbnail_width: 236, thumbnail_height: '354' })).toEqual({ id: '1234567', url: 'https://www.pinterest.com/pin/1234567/', titre: 'Table de fête', auteur: 'Une fleuriste', vignette: 'https://i.pinimg.com/236x/a/b/c.jpg', largeur: 236, hauteur: 354 });
    for (const v of ['https://pinimg.com.exemple.fr/a.jpg', 'http://i.pinimg.com/a.jpg', 'javascript:alert(1)', undefined]) expect(lireReponse('1234567', { title: 'Pinterest', thumbnail_url: v })).toEqual({ id: '1234567', url: 'https://www.pinterest.com/pin/1234567/' });
    expect(tailles('https://i.pinimg.com/236x/a/b/c.jpg')).toContain('https://i.pinimg.com/474x/a/b/c.jpg 474w'); expect(tailles('https://i.pinimg.com/originals/c.jpg')).toBeUndefined();
    expect(lireReponse('1234567', 'n’importe quoi')).toEqual({ id: '1234567', url: 'https://www.pinterest.com/pin/1234567/' });
  });
});
