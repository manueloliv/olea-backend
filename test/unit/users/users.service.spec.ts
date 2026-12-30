import { UsersService } from '../../../src/modules/users/users.service';
import { aUser, IDS } from '../../support/builders';
import { mockRepository } from '../../support/mocks';

describe('UsersService', () => {
  let repo: ReturnType<typeof mockRepository>;
  let service: UsersService;

  beforeEach(() => {
    repo = mockRepository();
    service = new UsersService(repo as any);
  });

  it.each([
    ['findByEmail', 'email', 'ana@olea.app'],
    ['findById', 'id', IDS.owner],
  ])('%s busca por %s', async (method, field, value) => {
    // Arrange
    repo.findOne.mockResolvedValue(aUser());
    // Act
    const result = await (service as any)[method](value);
    // Assert
    expect(result).toEqual(aUser());
    expect(repo.findOne).toHaveBeenCalledWith({ where: { [field]: value } });
  });

  it('create usa el rol user por defecto', async () => {
    // Arrange
    const email = 'ana@olea.app';
    // Act
    const result = await service.create(email, 'hash');
    // Assert
    expect(result).toMatchObject({ email, passwordHash: 'hash', role: 'user' });
  });

  it('updatePassword actualiza solo el hash', async () => {
    // Arrange
    const hash = 'nuevo';
    // Act
    await service.updatePassword(IDS.owner, hash);
    // Assert
    expect(repo.update).toHaveBeenCalledWith({ id: IDS.owner }, { passwordHash: hash });
  });
});
