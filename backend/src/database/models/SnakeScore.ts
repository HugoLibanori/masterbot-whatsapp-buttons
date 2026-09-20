import { Sequelize, Model, DataTypes, InferAttributes, InferCreationAttributes } from 'sequelize';

export default class SnakeScore extends Model<
  InferAttributes<SnakeScore>,
  InferCreationAttributes<SnakeScore>
> {
  declare id?: number;
  declare user_id: string;
  declare user_name: string;
  declare chat_id: string | null;
  declare score: number;
  declare matches_played: number;
  declare created_at?: Date;
  declare updated_at?: Date;

  static initial(sequelize: Sequelize) {
    SnakeScore.init(
      {
        id: {
          type: DataTypes.INTEGER,
          autoIncrement: true,
          primaryKey: true,
        },
        user_id: {
          type: DataTypes.STRING(100),
          allowNull: false,
          unique: true,
        },
        user_name: {
          type: DataTypes.STRING(150),
          allowNull: false,
          defaultValue: '',
        },
        chat_id: {
          type: DataTypes.STRING(100),
          allowNull: true,
        },
        score: {
          type: DataTypes.INTEGER,
          allowNull: false,
          defaultValue: 0,
        },
        matches_played: {
          type: DataTypes.INTEGER,
          allowNull: false,
          defaultValue: 1,
        },
      },
      {
        sequelize,
        tableName: 'snake_scores',
        timestamps: true,
        createdAt: 'created_at',
        updatedAt: 'updated_at',
      },
    );
  }
}
