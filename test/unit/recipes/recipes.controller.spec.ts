import { NotFoundException } from '@nestjs/common';
import { RecipesController } from '../../../src/modules/recipes/recipes.controller';
import { SharedRecipesController } from '../../../src/modules/recipes/shared-recipes.controller';
import { aRecipe, IDS } from '../../support/builders';

describe('RecipesController', () => {
  let service: any;
  let pdf: any;
  let controller: RecipesController;
  const user = { userId: IDS.owner, email: 'ana@olea.app', role: 'user' };
  const id = IDS.recipe;

  beforeEach(() => {
    service = {};
    for (const m of ['create', 'findMine', 'findDisabled', 'search', 'findOwnedOrFail', 'update', 'reorderSteps', 'toggleFavorite',
      'setEnabled', 'scaleServings', 'createShareLink', 'revokeShareLink', 'findByShareToken']) {
      service[m] = jest.fn(async () => m);
    }
    pdf = { generateRecipePdf: jest.fn(async () => Buffer.from('%PDF-1.3')) };
    controller = new RecipesController(service, pdf);
  });

  const cases: [string, (c: RecipesController) => unknown, string, unknown[]][] = [
    ['create', (c) => c.create(user, {} as any), 'create', [IDS.owner, {}]],
    ['findMine', (c) => c.findMine(user, {}), 'findMine', [IDS.owner, {}]],
    ['findDisabled', (c) => c.findDisabled(user, { page: 2 }), 'findDisabled', [IDS.owner, { page: 2 }]],
    ['search', (c) => c.search(user, { query: 'pan' }), 'search', [IDS.owner, { query: 'pan' }]],
    ['findOne', (c) => c.findOne(user, id), 'findOwnedOrFail', [id, user]],
    ['update', (c) => c.update(user, id, {}), 'update', [id, user, {}]],
    ['reorderSteps', (c) => c.reorderSteps(user, id, { orderedStepIds: [] }), 'reorderSteps', [id, user, { orderedStepIds: [] }]],
    ['toggleFavorite', (c) => c.toggleFavorite(user, id), 'toggleFavorite', [id, user]],
    ['disable', (c) => c.disable(user, id), 'setEnabled', [id, user, false]],
    ['enable', (c) => c.enable(user, id), 'setEnabled', [id, user, true]],
    ['scaleServings', (c) => c.scaleServings(user, id, { servings: 6 }), 'scaleServings', [id, user, 6]],
    ['createShareLink', (c) => c.createShareLink(user, id), 'createShareLink', [id, user]],
    ['revokeShareLink', (c) => c.revokeShareLink(user, id), 'revokeShareLink', [id, user]],
  ];

  it.each(cases)('%s delega con los argumentos correctos', async (_name, call, method, args) => {
    // Arrange: servicio falso preparado en beforeEach
    // Act
    await call(controller);
    // Assert
    expect(service[method]).toHaveBeenCalledWith(...args);
  });

  it.each([
    ['Pan casero', 'filename="Pan casero.pdf"'],
    ['Añejo "especial" 🍞', 'filename="Anejo especial.pdf"'],
    ['🍞🍞', 'filename="receta.pdf"'],
  ])('exportPdf genera un nombre seguro para "%s"', async (name, expected) => {
    // Arrange
    service.findOwnedOrFail.mockResolvedValue(aRecipe({ name }));
    const res: any = { set: jest.fn(), end: jest.fn() };
    // Act
    await controller.exportPdf(user, id, res);
    // Assert
    const headers = res.set.mock.calls[0][0];
    expect(headers['Content-Type']).toBe('application/pdf');
    expect(headers['Content-Disposition']).toContain(expected);
    expect(res.end).toHaveBeenCalledWith(Buffer.from('%PDF-1.3'));
  });

  it('exportPdf no genera nada si la receta no existe', async () => {
    // Arrange
    service.findOwnedOrFail.mockRejectedValue(new NotFoundException());
    // Act
    const act = controller.exportPdf(user, id, {} as any);
    // Assert
    await expect(act).rejects.toThrow(NotFoundException);
    expect(pdf.generateRecipePdf).not.toHaveBeenCalled();
  });

  it('exportPdf propaga un fallo del generador', async () => {
    // Arrange
    service.findOwnedOrFail.mockResolvedValue(aRecipe());
    pdf.generateRecipePdf.mockRejectedValue(new Error('pdf'));
    // Act
    const act = controller.exportPdf(user, id, {} as any);
    // Assert
    await expect(act).rejects.toThrow('pdf');
  });

  it('el controlador público delega el token', async () => {
    // Arrange
    const shared = new SharedRecipesController(service);
    // Act
    await shared.findByShareToken('t');
    // Assert
    expect(service.findByShareToken).toHaveBeenCalledWith('t');
  });
});
