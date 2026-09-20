export async function up(queryInterface, Sequelize) {
  let table;
  try {
    table = await queryInterface.describeTable('snake_scores');
  } catch {
    table = null;
  }
  if (table) return;

  await queryInterface.createTable('snake_scores', {
    id: {
      type: Sequelize.INTEGER,
      autoIncrement: true,
      primaryKey: true,
      allowNull: false,
    },
    user_id: {
      type: Sequelize.STRING(100),
      allowNull: false,
      unique: true,
    },
    user_name: {
      type: Sequelize.STRING(150),
      allowNull: false,
      defaultValue: '',
    },
    chat_id: {
      type: Sequelize.STRING(100),
      allowNull: true,
    },
    score: {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    matches_played: {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    created_at: {
      type: Sequelize.DATE,
      allowNull: false,
      defaultValue: Sequelize.fn('now'),
    },
    updated_at: {
      type: Sequelize.DATE,
      allowNull: false,
      defaultValue: Sequelize.fn('now'),
    },
  });

  try {
    await queryInterface.addIndex('snake_scores', ['score']);
  } catch {}
}

export async function down(queryInterface) {
  return await queryInterface.dropTable('snake_scores').catch(() => {});
}
