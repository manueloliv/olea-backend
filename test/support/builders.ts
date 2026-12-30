// Constructores de datos: cada prueba solo declara en su Arrange lo que le importa.
export const IDS = {
  owner: '11111111-1111-4111-8111-111111111111',
  other: '22222222-2222-4222-8222-222222222222',
  recipe: '33333333-3333-4333-8333-333333333333',
  category: '44444444-4444-4444-8444-444444444444',
  measure: '55555555-5555-4555-8555-555555555555',
  ingredient: '66666666-6666-4666-8666-666666666666',
  step: '77777777-7777-4777-8777-777777777777',
  missing: '99999999-9999-4999-8999-999999999999',
};

export const PNG_1X1 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
export const WEBP_1X1 = 'UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=';

export const owner = { userId: IDS.owner, role: 'user' };
export const stranger = { userId: IDS.other, role: 'user' };
export const admin = { userId: IDS.other, role: 'admin' };

export const aPhoto = (o: any = {}) => ({ base64Data: PNG_1X1, extension: 'png', sizeBytes: 70, ...o });

export const anIngredientInput = (o: any = {}) => ({
  freeTextName: 'Harina',
  quantity: 200,
  measureId: IDS.measure,
  ...o,
});

export const aStepInput = (o: any = {}) => ({ content: 'Mezclar todo', order: 0, ...o });

export const aRecipeDto = (o: any = {}) => ({
  name: 'Pan casero',
  categoryId: IDS.category,
  ingredients: [anIngredientInput()],
  steps: [aStepInput()],
  ...o,
});

export const aRecipe = (o: any = {}): any => ({
  id: IDS.recipe,
  ownerId: IDS.owner,
  name: 'Pan casero',
  categoryId: IDS.category,
  category: { id: IDS.category, name: 'Panadería' },
  servings: 4,
  isEnabled: true,
  isFavorite: false,
  photos: [],
  ingredients: [{ order: 0, quantity: 200, freeTextName: 'Harina', measure: { abbreviation: 'g' }, allergens: [] }],
  steps: [{ order: 0, content: 'Mezclar todo' }],
  ...o,
});

export const aUser = (o: any = {}): any => ({
  id: IDS.owner,
  email: 'ana@olea.app',
  passwordHash: 'hash',
  role: 'user',
  isEnabled: true,
  ...o,
});
