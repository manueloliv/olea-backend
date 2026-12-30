/** Repositorio falso nuevo en cada llamada: no se arrastran llamadas entre pruebas. */
export const mockRepository = () => ({
  create: jest.fn((data: any) => ({ ...data })),
  save: jest.fn(async (data: any) => data),
  find: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn(),
  increment: jest.fn(),
  delete: jest.fn(),
  createQueryBuilder: jest.fn(),
});

export const mockQueryBuilder = (result: any[] = []) => {
  const qb: any = {};
  for (const method of ['leftJoinAndSelect', 'where', 'andWhere', 'orderBy', 'addOrderBy', 'skip', 'take']) {
    qb[method] = jest.fn(() => qb);
  }
  qb.getMany = jest.fn(async () => result);
  return qb;
};
